(function (root) {
  'use strict';

  const $ = id => document.getElementById(id);
  const Registry = () => root.PoeEconomyRegistry;
  const PriceEngine = () => root.PoeEconomyPriceEngine;
  const Charts = () => root.PoeEconomyCharts;
  const isTr = () => root.PoeI18n?.getLanguage?.() === 'tr';
  const tr = (en, trTxt) => (isTr() ? trTxt : en);

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const state = {
    initialized: false,
    activeTab: 'market', // 'market' | 'watchlist' | 'tools' | 'integration'
    league: 'Conquerors of Wraeclast',
    leagues: [],
    marketView: null,
    watchlist: { favorites: [], groups: ['Weapon Crafting', 'Armour Crafting', 'Omens', 'Essences', 'Farming Materials', 'Gems'], alerts: [], alertHistory: [], craftingBasket: [] },
    searchQuery: '',
    category: 'all',
    lens: 'all', // 'all' | 'gainers' | 'losers' | 'volume' | 'valuable' | 'volatile' | 'low_vol' | 'favorites' | 'stale'
    priceUnit: 'adaptive', // 'adaptive' | 'exalted' | 'divine' | 'chaos'
    sortBy: 'value_desc',
    timeframe: '24h', // '1h' | '24h' | '7d'
    pageSize: 60,
    pageOffset: 0,
    selectedItemKey: '',
    detailData: null,
    detailLoading: false,
    chartSeriesSource: 'auto', // 'auto' | 'ggg' | 'ninja'
    chartRange: 'all', // '24h' | '3d' | '7d' | '30d' | 'all'
    compareKeys: [],
    compareDataMap: new Map(),
    compareMode: 'percent',
    convFromKey: 'currency:divine',
    convToKey: 'currency:exalted',
    convAmount: 5,
    favGroupFilter: 'all',
    alertDraft: { itemKey: '', condition: 'below', threshold: 2, quoteCurrency: 'divine', cooldown: 60 },
    filterSuggestions: [],
    syncProgress: null,
    searchDebounceTimer: null
  };

  function catLabel(catId) {
    const c = Registry().ECONOMY_CATEGORIES.find(x => x.id === catId);
    return c ? (isTr() ? c.labelTr : c.labelEn) : catId;
  }

  const NEUTRAL_ICON_URI = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">' +
    '<rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.5"/>' +
    '<path d="M14 6l5 8-5 8-5-8z" fill="#B4C1C9" fill-opacity="0.22" stroke="#B4C1C9" stroke-width="1.2"/>' +
    '</svg>'
  );

  function makeNeutralCatSvg(shapePath, strokeCol = '#B4C1C9') {
    return 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">` +
      `<rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.4"/>` +
      `<path d="${shapePath}" fill="${strokeCol}" fill-opacity="0.16" stroke="${strokeCol}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `</svg>`
    );
  }

  const NEUTRAL_CAT_SVGS = {
    currency: makeNeutralCatSvg('M14 6a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M14 10v8 M10 14h8', '#E1C27B'),
    omens: makeNeutralCatSvg('M14 6l6 4v7c0 3-6 5-6 5s-6-2-6-5v-7l6-4z', '#98BDD3'),
    essences: makeNeutralCatSvg('M14 5l4.5 6.5L14 23L9.5 11.5L14 5z', '#87D4A0'),
    runes: makeNeutralCatSvg('M10 6h8l2 8-6 8-6-8 2-8z M14 9v9', '#B4C1C9'),
    soul_cores: makeNeutralCatSvg('M14 5l5 5v8l-5 5-5-5v-8l5-5z', '#E1C27B'),
    forgemarks: makeNeutralCatSvg('M9 8h10v4H9z M12 12v10h4V12', '#B4C1C9'),
    crafting_materials: makeNeutralCatSvg('M8 10l6-4 6 4v8l-6 4-6-4z', '#B4C1C9'),
    fragments: makeNeutralCatSvg('M7 20l5-13 5 6 4-3-2 10H7z', '#98BDD3'),
    gems: '../assets/gems/skill.png'
  };

  // Verified local PNGs in assets/currency/ — exact match only, never substitute one orb for another
  const LOCAL_CURRENCY_BY_KEY = {
    'alch': 'alch.png', 'orb-of-alchemy': 'alch.png',
    'annul': 'annul.png', 'orb-of-annulment': 'annul.png',
    'artificer': 'artificers.png', 'artificers-orb': 'artificers.png',
    'artificers-shard': 'artificers-shard.png',
    'aug': 'aug.png', 'orb-of-augmentation': 'aug.png',
    'greater-orb-of-augmentation': 'greater-orb-of-augmentation.png',
    'perfect-orb-of-augmentation': 'perfect-orb-of-augmentation.png',
    'bauble': 'bauble.png', 'glassblowers-bauble': 'bauble.png',
    'chance': 'chance.png', 'orb-of-chance': 'chance.png', 'chance-shard': 'chance-shard.png',
    'chaos': 'chaos.png', 'chaos-orb': 'chaos.png',
    'greater-chaos-orb': 'greater-chaos-orb.png', 'perfect-chaos-orb': 'perfect-chaos-orb.png',
    'cryptic-key': 'cryptic-key.png',
    'divine': 'divine.png', 'divine-orb': 'divine.png',
    'etcher': 'etcher.png', 'arcanists-etcher': 'etcher.png',
    'exalted': 'exalted.png', 'exalted-orb': 'exalted.png',
    'greater-exalted-orb': 'greater-exalted-orb.png', 'perfect-exalted-orb': 'perfect-exalted-orb.png',
    'fracturing-orb': 'fracturing-orb.png',
    'gcp': 'gcp.png', 'gemcutters-prism': 'gcp.png',
    'lesser-jewellers-orb': 'lesser-jewellers-orb.png',
    'greater-jewellers-orb': 'greater-jewellers-orb.png',
    'perfect-jewellers-orb': 'perfect-jewellers-orb.png',
    'hinekoras-lock': 'hinekoras-lock.png',
    'mark-of-silas': 'mark-of-silas.png',
    'mirror': 'mirror.png', 'mirror-of-kalandra': 'mirror.png',
    'regal': 'regal.png', 'regal-orb': 'regal.png',
    'greater-regal-orb': 'greater-regal-orb.png', 'perfect-regal-orb': 'perfect-regal-orb.png',
    'regal-shard': 'regal-shard.png',
    'scrap': 'scrap.png', 'armourers-scrap': 'scrap.png',
    'transmute': 'transmute.png', 'orb-of-transmutation': 'transmute.png',
    'greater-orb-of-transmutation': 'greater-orb-of-transmutation.png',
    'perfect-orb-of-transmutation': 'perfect-orb-of-transmutation.png',
    'transmutation-shard': 'transmutation-shard.png',
    'vaal': 'vaal.png', 'vaal-orb': 'vaal.png',
    'whetstone': 'whetstone.png', 'blacksmiths-whetstone': 'whetstone.png',
    'wisdom': 'wisdom.png', 'scroll-of-wisdom': 'wisdom.png'
  };

  const failedRemoteIconUrls = new Set();
  if (typeof window !== 'undefined' && !window.__poeEcoImgFailHook) {
    window.__poeEcoImgFailHook = url => { if (url) failedRemoteIconUrls.add(url); };
  }

  function resolveVerifiedLocalArt(item) {
    const idKey = String(item?.id || '').trim().toLowerCase();
    const slugName = String(item?.name || '').trim().toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const exactFile = LOCAL_CURRENCY_BY_KEY[idKey] || LOCAL_CURRENCY_BY_KEY[slugName];
    if (exactFile) return `../assets/currency/${exactFile}`;
    const nm = String(item?.name || '').toLowerCase();
    if (/\bskill gem\b/.test(nm)) return '../assets/gems/skill.png';
    if (/\bspirit gem\b/.test(nm)) return '../assets/gems/spirit.png';
    if (/\bsupport gem\b/.test(nm)) return '../assets/gems/support.png';
    return '';
  }

  function resolveFallbackArt(item) {
    const localExact = resolveVerifiedLocalArt(item);
    if (localExact) return localExact;
    if (item?.fallbackImage && !/^https?:/i.test(item.fallbackImage)) return item.fallbackImage;
    return NEUTRAL_CAT_SVGS[item?.category] || NEUTRAL_ICON_URI;
  }

  function itemArtHtml(item, cls = 'eco-item-ico', eager = false) {
    const localExact = resolveVerifiedLocalArt(item);
    const neutralFb = resolveFallbackArt(item);
    if (localExact) {
      return `<img class="${cls}" src="${esc(localExact)}" width="30" height="30" decoding="async" alt="">`;
    }
    const remoteSrc = item?.image && !failedRemoteIconUrls.has(item.image) ? item.image : '';
    const src = remoteSrc || neutralFb;
    const loadAttr = eager ? '' : 'loading="lazy"';
    return `<img class="${cls}" src="${esc(src)}" width="30" height="30" decoding="async" referrerpolicy="no-referrer" ${loadAttr} style="background:url('${esc(neutralFb)}') center/contain no-repeat" data-fb="${esc(neutralFb)}" alt="" onerror="if(window.__poeEcoImgFailHook)window.__poeEcoImgFailHook(this.getAttribute('src'));if(this.dataset.fb && this.src !== this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb='';}else{this.onerror=null;this.src='${esc(NEUTRAL_ICON_URI)}';}">`;
  }

  function currencyBadgeHtml(unit, ratios) {
    const map = { divine: '../assets/currency/divine.png', chaos: '../assets/currency/chaos.png', exalted: '../assets/currency/exalted.png' };
    if (!map[unit]) return '';
    return `<img class="eco-unit-ico" src="${map[unit]}" alt="">`;
  }

  function formatDelta(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return `<span class="eco-delta is-na">N/A</span>`;
    const v = Number(pct);
    const sign = v > 0 ? '+' : '';
    const cls = v > 0 ? 'is-up' : (v < 0 ? 'is-down' : 'is-flat');
    return `<span class="eco-delta ${cls}">${sign}${v.toFixed(1)}%</span>`;
  }

  function formatVol(exaltedVol, ratios) {
    if (!Number.isFinite(exaltedVol) || exaltedVol <= 0) return '—';
    const divEx = Number(ratios?.divineExalted) || null;
    if (divEx && exaltedVol >= divEx * 10) return `${Math.round(exaltedVol / divEx).toLocaleString('en-US')} Div`;
    return `${Math.round(exaltedVol).toLocaleString('en-US')} Ex`;
  }

  function getFilteredSortedItems() {
    const items = state.marketView?.items || [];
    const q = state.searchQuery.trim().toLowerCase();
    const favIds = new Set((state.watchlist?.favorites || []).map(f => f.id));

    let list = items.filter(it => {
      if (state.category !== 'all' && it.category !== state.category) return false;
      if (state.lens === 'favorites' && !favIds.has(it.id)) return false;
      if (state.lens === 'gainers' && (it.lowVolume || !(it.change24hPct > 0))) return false;
      if (state.lens === 'losers' && (it.lowVolume || !(it.change24hPct < 0))) return false;
      if (state.lens === 'low_vol' && !it.lowVolume) return false;
      if (state.lens === 'volatile' && !Number.isFinite(it.volatilityPct)) return false;
      if (state.lens === 'stale' && !it.stale) return false;
      if (q) {
        const hay = `${it.name} ${it.id} ${it.category} ${catLabel(it.category)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const changeKey = state.timeframe === '1h' ? 'change1hPct' : (state.timeframe === '7d' ? 'change7dPct' : 'change24hPct');
    const dirSort = (a, b, getter, desc = true) => {
      const av = getter(a);
      const bv = getter(b);
      const af = Number.isFinite(av);
      const bf = Number.isFinite(bv);
      if (!af && !bf) return 0;
      if (!af) return 1;
      if (!bf) return -1;
      return desc ? (bv - av) : (av - bv);
    };

    if (state.lens === 'volume' || state.sortBy === 'volume_desc') {
      list.sort((a, b) => dirSort(a, b, x => x.volumeExalted, true));
    } else if (state.sortBy === 'value_asc') {
      list.sort((a, b) => dirSort(a, b, x => x.exaltedValue, false));
    } else if (state.sortBy === 'gainers' || state.sortBy === 'change_desc') {
      list.sort((a, b) => dirSort(a, b, x => x.lowVolume ? null : x[changeKey], true));
    } else if (state.sortBy === 'losers' || state.sortBy === 'change_asc') {
      list.sort((a, b) => dirSort(a, b, x => x.lowVolume ? null : x[changeKey], false));
    } else if (state.sortBy === 'name_asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (state.lens === 'volatile') {
      list.sort((a, b) => dirSort(a, b, x => x.volatilityPct, true));
    } else {
      // Strictly normalized Exalted comparison — never ranks 10 Ex above 2 Div!
      list.sort((a, b) => dirSort(a, b, x => x.exaltedValue, true));
    }

    return list;
  }

  async function selectItemDetail(itemKey) {
    state.selectedItemKey = itemKey;
    const item = (state.marketView?.items || []).find(x => x.key === itemKey || x.id === itemKey);
    if (!item) return;
    state.detailLoading = true;
    state.detailData = null;
    renderCurrentView();
    try {
      const det = await root.poeCompanion?.getEconomyItemDetail?.({
        league: state.league,
        id: item.id,
        category: item.category,
        ninjaType: item.ninjaType,
        detailsId: item.detailsId,
        name: item.name
      });
      if (state.selectedItemKey === itemKey && det?.ok) {
        state.detailData = det;
      }
    } catch {}
    state.detailLoading = false;
    renderCurrentView();
  }

  async function loadWatchlist() {
    try {
      const wl = await root.poeCompanion?.getEconomyWatchlist?.();
      if (wl) state.watchlist = wl;
    } catch {}
  }

  async function saveWatchlist(patch) {
    try {
      const saved = await root.poeCompanion?.saveEconomyWatchlist?.(patch);
      if (saved) state.watchlist = saved;
    } catch {}
  }

  function addItemToBasket(item, qty = 1) {
    if (!item) return;
    const basket = [...(state.watchlist.craftingBasket || [])];
    const ex = basket.find(b => b.id === item.id);
    if (ex) ex.qty = Math.max(1, Number(ex.qty || 1) + qty);
    else basket.push({ id: item.id, name: item.name, category: item.category, image: item.image, qty });
    saveWatchlist({ craftingBasket: basket }).then(() => renderCurrentView());
  }

  function importMaterialsFromCrafting(materialsList = []) {
    if (!state.initialized) init();
    const basket = [...(state.watchlist.craftingBasket || [])];
    for (const m of (materialsList || [])) {
      const nm = String(m.name || '').trim();
      if (!nm) continue;
      const mkt = (state.marketView?.items || []).find(x => x.name.toLowerCase() === nm.toLowerCase());
      const id = mkt?.id || m.id || nm.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const existing = basket.find(b => b.id === id);
      if (existing) existing.qty += Number(m.qty) || 1;
      else basket.push({ id, name: mkt?.name || nm, category: mkt?.category || 'currency', image: mkt?.image || '', qty: Number(m.qty) || 1 });
    }
    saveWatchlist({ craftingBasket: basket }).then(() => {
      document.querySelector('.nav[data-page="economy"]')?.click();
      state.activeTab = 'integration';
      renderAll();
    });
  }

  function renderHeaderStrip() {
    const hdr = $('eco-top-strip');
    if (!hdr) return;
    const mv = state.marketView;
    const ratios = mv?.ratios || {};
    const divEx = ratios.divineExalted ? Math.round(ratios.divineExalted) : '—';
    const chEx = ratios.chaosExalted ? Number(ratios.chaosExalted).toFixed(1) : '—';
    const divCh = ratios.divineChaos ? Number(ratios.divineChaos).toFixed(1) : '—';
    const topGain = mv?.movers?.topGainers?.[0];
    const topLoss = mv?.movers?.topLosers?.[0];
    const lastTs = mv?.lastSyncIso ? new Date(mv.lastSyncIso).toLocaleTimeString() : tr('Not synced', 'Senkronize edilmedi');

    const leagueOpts = (state.leagues.length ? state.leagues : [{ name: state.league, displayName: state.league }])
      .map(l => `<option value="${esc(l.name)}" ${l.name === state.league ? 'selected' : ''}>${esc(l.displayName || l.name)}</option>`).join('');

    hdr.innerHTML = `
      <div class="eco-strip-top">
        <div class="eco-league-controls">
          <label class="lf-inline-field">
            <span>${tr('League', 'Lig')}</span>
            <select id="eco-league-select">${leagueOpts}</select>
          </label>
          <button type="button" class="primary compact-btn" id="eco-sync-btn" ${state.syncProgress?.running ? 'disabled' : ''}>
            ${state.syncProgress?.running ? `${tr('Syncing…', 'Eşitleniyor…')} ${state.syncProgress.progress || 0}%` : tr('Sync Exchange', 'Piyasayı Güncelle')}
          </button>
          <button type="button" class="secondary compact-btn" id="eco-sync-ggg-btn" title="${tr('Fetch last 12 hourly closed official GGG Exchange buckets', 'Son 12 kapanmış resmi GGG saatlik borsa verisini indir')}">
            ${tr('GGG Hourly (12h)', 'GGG Saatlik (12s)')}
          </button>
          ${state.syncProgress?.running ? `<button type="button" class="secondary compact-btn" id="eco-sync-cancel">${tr('Cancel', 'İptal')}</button>` : ''}
        </div>
        <div class="eco-kpis">
          <div class="eco-kpi"><small>DIV / EX</small><b>${currencyBadgeHtml('divine', ratios)}1 : ${divEx}</b></div>
          <div class="eco-kpi"><small>DIV / CHAOS</small><b>${currencyBadgeHtml('divine', ratios)}1 : ${divCh}</b></div>
          <div class="eco-kpi"><small>CHAOS / EX</small><b>${currencyBadgeHtml('chaos', ratios)}1 : ${chEx}</b></div>
          ${topGain ? `<div class="eco-kpi is-up"><small>${tr('Top Gainer', 'En Çok Artan')}</small><b>${esc(topGain.name)} (+${topGain.change24hPct?.toFixed(1)}%)</b></div>` : ''}
          ${topLoss ? `<div class="eco-kpi is-down"><small>${tr('Top Loser', 'En Çok Düşen')}</small><b>${esc(topLoss.name)} (${topLoss.change24hPct?.toFixed(1)}%)</b></div>` : ''}
          <div class="eco-kpi"><small>${tr('Updated', 'Güncelleme')}</small><b>${esc(lastTs)}${mv?.stale ? ` <span class="badge is-warn">${tr('Stale', 'Eski')}</span>` : ''}</b></div>
        </div>
      </div>
      <div class="eco-meta-hint hint">
        ${esc(ratios.primarySource || '')} · ${mv?.items?.length || 0} ${tr('market items tracked', 'piyasa ürünü izleniyor')} · ${mv?.hourlyBucketCount || 0} ${tr('GGG hourly buckets cached', 'GGG saatlik veri havuzu')}
        ${state.syncProgress?.lastError ? ` · <span class="text-warn">${esc(state.syncProgress.lastError)}</span>` : ''}
      </div>
    `;
  }

  function renderDetailPanel() {
    const item = (state.marketView?.items || []).find(x => x.key === state.selectedItemKey || x.id === state.selectedItemKey);
    if (!item) return '';
    const ratios = state.marketView?.ratios || {};
    const det = state.detailData;
    const isFav = (state.watchlist.favorites || []).some(f => f.id === item.id);
    const inCompare = state.compareKeys.includes(item.key);

    const gggPts = det?.gggHourlySeries || [];
    const ninjaPts = det?.ninjaDailySeries || [];
    const activePts = state.chartSeriesSource === 'ggg' ? gggPts : (state.chartSeriesSource === 'ninja' ? ninjaPts : (gggPts.length >= 2 ? gggPts : ninjaPts));

    const nowMs = Date.now();
    const rangeCutoff = { '24h': 86400000, '3d': 3 * 86400000, '7d': 7 * 86400000, '30d': 30 * 86400000 }[state.chartRange] || null;
    const rangedPts = rangeCutoff ? activePts.filter(p => (nowMs - p.tsMs) <= rangeCutoff) : activePts;

    const unitMode = state.priceUnit === 'adaptive' ? 'exalted' : state.priceUnit;
    const pAdaptive = PriceEngine().formatAdaptivePrice(item.exaltedValue, ratios, 'adaptive');
    const stStats = det?.stats;

    return `
      <aside class="eco-detail-pane">
        <div class="eco-detail-head">
          <div class="eco-detail-title">
            ${itemArtHtml(item, 'eco-detail-img', true)}
            <div>
              <h3>${esc(item.name)}</h3>
              <div class="eco-detail-badges">
                <span class="badge">${esc(catLabel(item.category))}</span>
                <span class="badge">${item.provider === 'ggg_currency_exchange' ? 'GGG Official Exchange' : 'poe.ninja Exchange'}</span>
                <span class="badge">${item.rateKind === 'derived_cross' ? tr('Derived Cross Rate', 'Dolaylı Çapraz Kur') : tr('Direct Market Rate', 'Doğrudan Piyasa')}</span>
                ${item.lowVolume ? `<span class="badge is-warn">${tr('Low Volume', 'Düşük Hacim')}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="actions" style="margin:0">
            <button type="button" class="secondary compact-btn" data-eco-fav="${esc(item.key)}">${isFav ? '★ ' + tr('Favorited', 'Favori') : '☆ ' + tr('Favorite', 'Favori Ekle')}</button>
            <button type="button" class="secondary compact-btn" data-eco-cmp="${esc(item.key)}">${inCompare ? '✓ ' + tr('Comparing', 'Karşılaştırmada') : '+ ' + tr('Compare', 'Karşılaştır')}</button>
            <button type="button" class="secondary compact-btn" data-eco-basket="${esc(item.key)}">+ ${tr('Basket', 'Sepete Ekle')}</button>
            <button type="button" class="secondary compact-btn" id="eco-detail-close">×</button>
          </div>
        </div>

        <div class="eco-detail-kpis">
          <div><small>${tr('Reference Price', 'Referans Fiyat')}</small><b>${esc(pAdaptive.text)}</b></div>
          <div><small>${tr('Exalted Eq.', 'Exalted Karşılığı')}</small><b>${PriceEngine().formatPreciseNumber(item.exaltedValue)} Ex</b></div>
          <div><small>${tr('Divine Eq.', 'Divine Karşılığı')}</small><b>${item.divineValue ? PriceEngine().formatPreciseNumber(item.divineValue) + ' Div' : '—'}</b></div>
          <div><small>${tr('24 hr Volume', '24 sa. Hacim')}</small><b>${formatVol(item.volumeExalted, ratios)}</b></div>
          <div><small>${tr('24 hr Change', '24 sa. Değişim')}</small><b>${formatDelta(item.change24hPct)}</b></div>
          <div><small>${tr('7 days Change', '7 gün Değişim')}</small><b>${formatDelta(item.change7dPct)}</b></div>
        </div>

        <div class="eco-chart-toolbar">
          <div class="lf-seg-pills">
            <button type="button" class="lf-seg ${state.chartSeriesSource === 'auto' ? 'active' : ''}" data-eco-src="auto">${tr('Auto', 'Otomatik')}</button>
            <button type="button" class="lf-seg ${state.chartSeriesSource === 'ggg' ? 'active' : ''}" data-eco-src="ggg">GGG Hourly (${gggPts.length})</button>
            <button type="button" class="lf-seg ${state.chartSeriesSource === 'ninja' ? 'active' : ''}" data-eco-src="ninja">poe.ninja Daily (${ninjaPts.length})</button>
          </div>
          <div class="lf-seg-pills">
            ${[
              { id: '24h', en: '24 hr', tr: '24 sa.' },
              { id: '3d', en: '3 days', tr: '3 gün' },
              { id: '7d', en: '7 days', tr: '7 gün' },
              { id: '30d', en: '30 days', tr: '30 gün' },
              { id: 'all', en: 'All', tr: 'Tümü' }
            ].map(r => `<button type="button" class="lf-seg ${state.chartRange === r.id ? 'active' : ''}" data-eco-range="${r.id}">${esc(tr(r.en, r.tr))}</button>`).join('')}
          </div>
        </div>

        <div class="eco-chart-host" id="eco-detail-chart-host">
          ${state.detailLoading ? `<div class="empty">${tr('Loading historical exchange observations…', 'Tarihsel borsa verileri yükleniyor…')}</div>` : ''}
        </div>

        ${stStats ? `
          <div class="eco-stats-grid">
            <div><small>${stStats.fullLeagueHistoryCovered ? tr('Observed High', 'Kayıtlı En Yüksek') : tr('Highest in Recorded History', 'Kayıtlı Geçmişin En Yükseği')}</small><b>${PriceEngine().formatPreciseNumber(stStats.observedMaxExalted)} Ex</b></div>
            <div><small>${tr('Lowest in Recorded History', 'Kayıtlı Geçmişin En Düşüğü')}</small><b>${PriceEngine().formatPreciseNumber(stStats.observedMinExalted)} Ex</b></div>
            <div><small>${tr('Series Average', 'Dönem Ortalaması')}</small><b>${PriceEngine().formatPreciseNumber(stStats.avgSeriesExalted)} Ex</b></div>
            <div><small>${tr('Volatility (StdDev)', 'Oynaklık (StdSapma)')}</small><b>${stStats.volatilityStdPct != null ? stStats.volatilityStdPct + '%' : '—'}</b></div>
            <div><small>${tr('Observations', 'Gözlem Sayısı')}</small><b>${stStats.observationCount}</b></div>
            <div><small>${tr('Last Observed', 'Son Gözlem')}</small><b>${stStats.lastObservedIso ? new Date(stStats.lastObservedIso).toLocaleString() : '—'}</b></div>
          </div>` : ''}

        ${det?.tradingPairs?.length ? `
          <div class="eco-pairs-box">
            <h4>${tr('Exchange Pair Explorer', 'İşlem Çiftleri (Market Pairs)')}</h4>
            <p class="hint" style="margin:2px 0 6px">${tr('Realized aggregate ratios; does not guarantee live order book depth or arbitrage profit.', 'Gerçekleşmiş saatlik/günlük ortalamalardır; anlık emir defterini veya garantili kârı ifade etmez.')}</p>
            <table class="eco-mini-table">
              <thead><tr><th>Pair</th><th>${tr('Rate', 'Kur')}</th><th>${tr('Volume', 'Hacim')}</th><th>${tr('Source', 'Kaynak')}</th></tr></thead>
              <tbody>
                ${det.tradingPairs.slice(0, 10).map(p => `
                  <tr>
                    <td><b>${esc(p.pair)}</b></td>
                    <td>${PriceEngine().formatPreciseNumber(p.rate)} ${esc(p.quoteId)}</td>
                    <td>${p.quoteVolume ? Math.round(p.quoteVolume).toLocaleString('en-US') + ' ' + esc(p.quoteId) : (p.volumePrimaryDivine ? p.volumePrimaryDivine.toFixed(1) + ' Div' : '—')}</td>
                    <td><small>${p.provider === 'ggg_currency_exchange' ? 'GGG Hourly' : 'poe.ninja'}</small></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : ''}
      </aside>
    `;
  }

  function buildMarketSplitInnerHtml() {
    const ratios = state.marketView?.ratios || {};
    const filtered = getFilteredSortedItems();
    const visible = filtered.slice(0, state.pageOffset + state.pageSize);
    const favIds = new Set((state.watchlist?.favorites || []).map(f => f.id));

    return `
      <div class="eco-table-wrap">
        <table class="eco-market-table">
          <thead>
            <tr>
              <th>${tr('Item', 'Eşya')}</th>
              <th>${tr('Price', 'Fiyat')}</th>
              <th class="col-hide-sm">${tr('1 hr', '1 sa.')}</th>
              <th>${tr('24 hr', '24 sa.')}</th>
              <th class="col-hide-md">${tr('7 days', '7 gün')}</th>
              <th class="col-hide-sm">${tr('24 hr Vol', '24 sa. Hacim')}</th>
              <th class="col-hide-md">${tr('Trend', 'Trend')}</th>
              <th>${tr('Actions', 'İşlem')}</th>
            </tr>
          </thead>
          <tbody>
            ${visible.map((it, idx) => {
              const pDisp = PriceEngine().formatAdaptivePrice(it.exaltedValue, ratios, state.priceUnit);
              const active = it.key === state.selectedItemKey;
              const isFav = favIds.has(it.id);
              return `
                <tr class="eco-row ${active ? 'is-selected' : ''}" data-eco-open="${esc(it.key)}">
                  <td class="eco-item-cell">
                    ${itemArtHtml(it, 'eco-item-ico', idx < 30)}
                    <div>
                      <strong class="no-i18n">${esc(it.name)}</strong>
                      <small>${esc(catLabel(it.category))}${it.lowVolume ? ` · <span class="eco-low-vol">${tr('Low Vol', 'Düşük Hacim')}</span>` : ''}</small>
                    </div>
                  </td>
                  <td class="eco-price-cell">${currencyBadgeHtml(pDisp.unit, ratios)}<b>${esc(pDisp.text)}</b></td>
                  <td class="col-hide-sm">${formatDelta(it.change1hPct)}</td>
                  <td>${formatDelta(it.change24hPct)}</td>
                  <td class="col-hide-md">${formatDelta(it.change7dPct)}</td>
                  <td class="col-hide-sm eco-vol-cell">${formatVol(it.volumeExalted, ratios)}</td>
                  <td class="col-hide-md">${Charts().renderSparklineSvg(it.sparkline7d)}</td>
                  <td class="eco-act-cell">
                    <button type="button" class="mini-btn ${isFav ? 'is-fav' : ''}" data-eco-fav="${esc(it.key)}" title="${tr('Favorite', 'Favori')}">${isFav ? '★' : '☆'}</button>
                    <button type="button" class="mini-btn" data-eco-cmp="${esc(it.key)}" title="${tr('Compare', 'Karşılaştır')}">⇄</button>
                    <button type="button" class="mini-btn" data-eco-alert-item="${esc(it.key)}" title="${tr('Price Alert', 'Fiyat Alarmı')}">🔔</button>
                  </td>
                </tr>`;
            }).join('') || `<tr><td colspan="8" class="empty">${tr('No matching items. Click "Sync Exchange" above to load live markets.', 'Eşleşen eşya yok. Canlı piyasa için yukarıdan "Piyasayı Güncelle"ye tıklayın.')}</td></tr>`}
          </tbody>
        </table>
        ${filtered.length > visible.length ? `<div class="eco-load-more"><button type="button" class="secondary compact-btn" id="eco-show-more">${tr('Load More', 'Daha Fazla Göster')} (${filtered.length - visible.length})</button></div>` : ''}
      </div>
      ${state.selectedItemKey ? renderDetailPanel() : ''}
    `;
  }

  function syncDetailChart() {
    if (state.selectedItemKey && !state.detailLoading && state.detailData) {
      const host = $('eco-detail-chart-host');
      const det = state.detailData;
      const gggPts = det.gggHourlySeries || [];
      const ninjaPts = det.ninjaDailySeries || [];
      const pts = state.chartSeriesSource === 'ggg' ? gggPts : (state.chartSeriesSource === 'ninja' ? ninjaPts : (gggPts.length >= 2 ? gggPts : ninjaPts));
      const cutoff = { '24h': 86400000, '3d': 3 * 86400000, '7d': 7 * 86400000, '30d': 30 * 86400000 }[state.chartRange] || null;
      const sliced = cutoff ? pts.filter(p => (Date.now() - p.tsMs) <= cutoff) : pts;
      Charts().renderMarketHistoryChart(host, sliced, {
        quoteCurrency: state.priceUnit === 'adaptive' ? 'exalted' : state.priceUnit,
        ratios: state.marketView?.ratios,
        lang: isTr() ? 'tr' : 'en'
      });
    }
  }

  function renderMarketResultsOnly() {
    const split = $('eco-market-split-host');
    if (!split) { renderMarketTab(); return; }
    split.className = `eco-main-split ${state.selectedItemKey ? 'has-detail' : ''}`;
    split.innerHTML = buildMarketSplitInnerHtml();
    syncDetailChart();
  }

  function renderMarketTab() {
    const el = $('eco-pane-market');
    if (!el) return;

    // Preserve #eco-search-input focus when already mounted!
    if ($('eco-market-split-host') && $('eco-search-input')) {
      el.querySelectorAll('[data-eco-cat]').forEach(b => b.classList.toggle('active', b.dataset.ecoCat === state.category));
      renderMarketResultsOnly();
      return;
    }

    el.innerHTML = `
      <div class="eco-toolbar">
        <div class="eco-search-row">
          <input type="search" id="eco-search-input" value="${esc(state.searchQuery)}" placeholder="${tr('Search Orb, Omen, Essence, Gem, Jawbone, Rune...', 'Orb, Omen, Essence, Gem, Jawbone, Rune ara...')}">
          <select id="eco-lens-select">
            <option value="all" ${state.lens === 'all' ? 'selected' : ''}>${tr('All Active', 'Tüm Piyasa')}</option>
            <option value="gainers" ${state.lens === 'gainers' ? 'selected' : ''}>${tr('Top Gainers (Liquid)', 'Yükselenler (Hacimli)')}</option>
            <option value="losers" ${state.lens === 'losers' ? 'selected' : ''}>${tr('Top Losers (Liquid)', 'Düşenler (Hacimli)')}</option>
            <option value="volume" ${state.lens === 'volume' ? 'selected' : ''}>${tr('Most Traded Volume', 'En Yüksek Hacim')}</option>
            <option value="valuable" ${state.lens === 'valuable' ? 'selected' : ''}>${tr('Highest Value', 'En Pahalılar')}</option>
            <option value="volatile" ${state.lens === 'volatile' ? 'selected' : ''}>${tr('High Volatility', 'Yüksek Oynaklık')}</option>
            <option value="low_vol" ${state.lens === 'low_vol' ? 'selected' : ''}>${tr('Low Volume Markets', 'Düşük Hacimli Piyasalar')}</option>
            <option value="favorites" ${state.lens === 'favorites' ? 'selected' : ''}>${tr('Favorites Only', 'Sadece Favoriler')}</option>
          </select>
          <select id="eco-unit-select">
            <option value="adaptive" ${state.priceUnit === 'adaptive' ? 'selected' : ''}>${tr('Adaptive Unit', 'Adaptif Birim')}</option>
            <option value="exalted" ${state.priceUnit === 'exalted' ? 'selected' : ''}>Exalted Orb</option>
            <option value="divine" ${state.priceUnit === 'divine' ? 'selected' : ''}>Divine Orb</option>
            <option value="chaos" ${state.priceUnit === 'chaos' ? 'selected' : ''}>Chaos Orb</option>
          </select>
          <select id="eco-sort-select">
            <option value="value_desc" ${state.sortBy === 'value_desc' ? 'selected' : ''}>${tr('Highest Price', 'En Pahalı')}</option>
            <option value="value_asc" ${state.sortBy === 'value_asc' ? 'selected' : ''}>${tr('Lowest Price', 'En Ucuz')}</option>
            <option value="volume_desc" ${state.sortBy === 'volume_desc' ? 'selected' : ''}>${tr('Highest Volume', 'En Yüksek Hacim')}</option>
            <option value="change_desc" ${state.sortBy === 'change_desc' ? 'selected' : ''}>${tr('Top Gainers %', 'En Çok Artan %')}</option>
            <option value="change_asc" ${state.sortBy === 'change_asc' ? 'selected' : ''}>${tr('Top Losers %', 'En Çok Düşen %')}</option>
            <option value="name_asc" ${state.sortBy === 'name_asc' ? 'selected' : ''}>${tr('Alphabetical', 'Alfabetik')}</option>
          </select>
        </div>
        <div class="eco-cat-pills">
          ${Registry().ECONOMY_CATEGORIES.map(c => `<button type="button" class="filter-pill ${state.category === c.id ? 'active' : ''}" data-eco-cat="${c.id}">${esc(isTr() ? c.labelTr : c.labelEn)}</button>`).join('')}
        </div>
      </div>

      <div id="eco-market-split-host" class="eco-main-split ${state.selectedItemKey ? 'has-detail' : ''}">
        ${buildMarketSplitInnerHtml()}
      </div>
    `;

    syncDetailChart();
  }

  function renderWatchlistTab() {
    const el = $('eco-pane-watchlist');
    if (!el) return;
    const itemsMap = new Map((state.marketView?.items || []).map(x => [x.id, x]));
    const ratios = state.marketView?.ratios || {};
    const groups = state.watchlist.groups || [];
    const favs = (state.watchlist.favorites || []).filter(f => state.favGroupFilter === 'all' || f.group === state.favGroupFilter);

    const allMarketOpts = (state.marketView?.items || []).slice(0, 200).map(it => `<option value="${esc(it.key)}" ${state.alertDraft.itemKey === it.key ? 'selected' : ''}>${esc(it.name)}</option>`).join('');

    el.innerHTML = `
      <div class="eco-two-col">
        <div class="panel">
          <div class="panel-head">
            <h3>${tr('Favorites & Watchlist Groups', 'Favoriler & Takip Grupları')}</h3>
            <select id="eco-fav-group-filter">
              <option value="all" ${state.favGroupFilter === 'all' ? 'selected' : ''}>${tr('All Groups', 'Tüm Gruplar')}</option>
              ${groups.map(g => `<option value="${esc(g)}" ${state.favGroupFilter === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
          </div>
          <div class="eco-fav-list">
            ${favs.map((f, idx) => {
              const live = itemsMap.get(f.id);
              const priceTxt = live ? PriceEngine().formatAdaptivePrice(live.exaltedValue, ratios, state.priceUnit).text : tr('Unavailable in League', 'Bu ligde veri yok');
              return `
                <div class="eco-fav-row">
                  <div class="eco-item-cell" data-eco-open="${esc(live?.key || f.id)}" style="cursor:pointer;flex:1">
                    ${itemArtHtml(live || f)}
                    <div>
                      <strong>${esc(live?.name || f.name)}</strong>
                      <small>${esc(f.group || 'General')} · ${esc(priceTxt)} · ${live ? formatDelta(live.change24hPct) : ''}</small>
                    </div>
                  </div>
                  <div class="eco-act-cell">
                    <select class="eco-mini-sel" data-eco-fav-grp="${esc(f.id)}">
                      ${groups.map(g => `<option value="${esc(g)}" ${f.group === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
                    </select>
                    <button type="button" class="mini-btn" data-eco-fav-up="${idx}">↑</button>
                    <button type="button" class="mini-btn" data-eco-fav-del="${esc(f.id)}">×</button>
                  </div>
                </div>`;
            }).join('') || `<div class="empty">${tr('No favorite items yet. Star any item in Market Explorer.', 'Henüz favori eşya yok. Piyasa sekmesinden ☆ butonuna basın.')}</div>`}
          </div>
        </div>

        <div class="panel">
          <h3>${tr('Price Alerts & History', 'Fiyat Alarmları & Geçmişi')}</h3>
          <div class="eco-alert-form">
            <label>${tr('Item', 'Eşya')}<select id="eco-al-item">${allMarketOpts}</select></label>
            <div class="two">
              <label>${tr('Condition', 'Koşul')}
                <select id="eco-al-cond">
                  <option value="below">${tr('Drops Below (≤)', 'Altına Düşerse (≤)')}</option>
                  <option value="above">${tr('Rises Above (≥)', 'Üstüne Çıkarsa (≥)')}</option>
                  <option value="change_24h_pct">${tr('24H % Change ≥', '24s Değişim % ≥')}</option>
                  <option value="min_volume">${tr('Volume Ex ≥', 'Hacim Ex ≥')}</option>
                  <option value="resumed_trading">${tr('Resumed Trading', 'Tekrar İşlem Görürse')}</option>
                </select>
              </label>
              <label>${tr('Threshold & Unit', 'Eşik Değer & Birim')}
                <div class="craft-budget-row">
                  <input type="number" id="eco-al-val" step="any" value="${state.alertDraft.threshold}">
                  <select id="eco-al-unit">
                    <option value="divine">Divine</option>
                    <option value="chaos">Chaos</option>
                    <option value="exalted">Exalted</option>
                  </select>
                </div>
              </label>
            </div>
            <button type="button" class="primary compact-btn" id="eco-al-add">${tr('+ Create Price Alert', '+ Alarm Oluştur')}</button>
          </div>
          <div class="divider"></div>
          <div class="eco-alert-list">
            ${(state.watchlist.alerts || []).map(a => `
              <div class="eco-fav-row">
                <div>
                  <strong>${esc(a.itemName)}</strong>
                  <small>${esc(a.condition)} ${esc(a.threshold)} ${esc(a.quoteCurrency)} · ${esc(a.league)} · ${a.lastTriggered ? tr('Triggered:', 'Son tetik:') + ' ' + new Date(a.lastTriggered).toLocaleString() : tr('Waiting new snapshot', 'Yeni veri bekleniyor')}</small>
                </div>
                <div class="eco-act-cell">
                  <button type="button" class="mini-btn" data-eco-al-toggle="${esc(a.id)}">${a.enabled ? tr('Active', 'Aktif') : tr('Paused', 'Durduruldu')}</button>
                  <button type="button" class="mini-btn" data-eco-al-del="${esc(a.id)}">×</button>
                </div>
              </div>`).join('') || `<div class="hint">${tr('No active price alerts configured.', 'Tanımlı fiyat alarmı yok.')}</div>`}
          </div>
          ${(state.watchlist.alertHistory || []).length ? `
            <div class="divider"></div>
            <h4>${tr('Triggered Notifications History', 'Tetiklenen Alarm Geçmişi')}</h4>
            <div class="eco-alert-list">
              ${state.watchlist.alertHistory.slice(0, 12).map(h => `<div class="hint">${esc(h.triggeredAt.slice(0, 16).replace('T', ' '))} · <b>${esc(h.itemName)}</b> (${h.observedValue} ${h.quoteCurrency})</div>`).join('')}
            </div>` : ''}
        </div>
      </div>
    `;
  }

  function buildConvResultHtml(fromItem, toItem, conv) {
    if (!conv?.ok || !fromItem || !toItem) {
      return `<div class="hint">${esc(conv?.reason || tr('Sync market data to calculate exact conversions.', 'Dönüşüm için piyasayı güncelleyin.'))}</div>`;
    }
    return `
      <div class="eco-conv-result">
        <div class="eco-conv-main">
          ${itemArtHtml(fromItem, 'eco-item-ico', true)} <b>${PriceEngine().formatPreciseNumber(conv.amount)} ${esc(fromItem.name)}</b>
          <span>=</span>
          ${itemArtHtml(toItem, 'eco-item-ico', true)} <strong class="eco-gold-val">${PriceEngine().formatPreciseNumber(conv.total)} ${esc(toItem.name)}</strong>
        </div>
        <small class="hint">1 ${esc(fromItem.name)} = ${PriceEngine().formatPreciseNumber(conv.unitRate)} ${esc(toItem.name)} · 1 ${esc(toItem.name)} = ${PriceEngine().formatPreciseNumber(conv.inverseRate)} ${esc(fromItem.name)}</small>
        <small class="hint">${conv.pathKind === 'direct' ? tr('Direct market pair', 'Doğrudan piyasa kuru') : tr('Cross conversion via Exalted reference', 'Exalted referansı üzerinden çapraz dönüşüm')}${conv.stale ? ` · ${tr('Cached/Stale', 'Önbellek/Eski veri')}` : ''}</small>
      </div>`;
  }

  function renderConvResultOnly() {
    const host = $('eco-conv-result-host');
    if (!host) { renderToolsTab(); return; }
    const items = state.marketView?.items || [];
    const fromItem = items.find(x => x.key === state.convFromKey) || items.find(x => x.id === 'divine') || items[0];
    const toItem = items.find(x => x.key === state.convToKey) || items.find(x => x.id === 'exalted') || items[1];
    const conv = fromItem && toItem ? PriceEngine().convertCurrency(fromItem, toItem, state.convAmount) : null;
    host.innerHTML = buildConvResultHtml(fromItem, toItem, conv);
  }

  function renderToolsTab() {
    const el = $('eco-pane-tools');
    if (!el) return;
    const items = state.marketView?.items || [];
    const fromItem = items.find(x => x.key === state.convFromKey) || items.find(x => x.id === 'divine') || items[0];
    const toItem = items.find(x => x.key === state.convToKey) || items.find(x => x.id === 'exalted') || items[1];
    if (fromItem) state.convFromKey = fromItem.key;
    if (toItem) state.convToKey = toItem.key;
    const conv = fromItem && toItem ? PriceEngine().convertCurrency(fromItem, toItem, state.convAmount) : null;
    const coreCurrencyIds = new Set(['divine', 'exalted', 'chaos', 'regal', 'alch', 'vaal', 'annul', 'mirror', 'greater-exalted-orb', 'perfect-exalted-orb', 'greater-chaos-orb', 'perfect-chaos-orb']);
    const optMap = new Map();
    for (const fixed of [fromItem, toItem, ...items.filter(x => coreCurrencyIds.has(x.id)), ...items.slice(0, 240)]) {
      if (fixed && !optMap.has(fixed.key)) optMap.set(fixed.key, fixed);
    }
    const itemOpts = [...optMap.values()].map(it => `<option value="${esc(it.key)}">${esc(it.name)}</option>`).join('');

    const cmpItems = state.compareKeys.map(k => items.find(x => x.key === k)).filter(Boolean);

    el.innerHTML = `
      <div class="eco-two-col">
        <div class="panel">
          <h3>${tr('Full-Precision Currency Converter', 'Gelişmiş Currency & Materyal Dönüştürücü')}</h3>
          <div class="eco-conv-box">
            <label>${tr('Amount', 'Miktar')}<input type="number" id="eco-conv-amt" min="0" step="any" value="${state.convAmount}"></label>
            <div class="eco-conv-pair">
              <label>${tr('From Currency / Material', 'Kaynak Eşya')}
                <select id="eco-conv-from">${itemOpts}</select>
              </label>
              <button type="button" class="secondary compact-btn" id="eco-conv-swap" title="${tr('Swap currencies', 'Ters çevir')}">⇄</button>
              <label>${tr('To Currency / Material', 'Hedef Eşya')}
                <select id="eco-conv-to">${itemOpts}</select>
              </label>
            </div>
            <div id="eco-conv-result-host">${buildConvResultHtml(fromItem, toItem, conv)}</div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>${tr('Multi-Item Market Comparison', 'Çoklu Eşya & Materyal Karşılaştırması')} (${cmpItems.length}/4)</h3>
            <div class="lf-seg-pills">
              <button type="button" class="lf-seg ${state.compareMode === 'percent' ? 'active' : ''}" data-eco-cmpmode="percent">${tr('% Performance', '% Performans')}</button>
              <button type="button" class="lf-seg ${state.compareMode === 'absolute' ? 'active' : ''}" data-eco-cmpmode="absolute">${tr('Absolute Ex', 'Mutlak Fiyat')}</button>
            </div>
          </div>
          <div class="eco-cmp-cards">
            ${cmpItems.map(it => `
              <div class="eco-cmp-card">
                <div class="eco-item-cell">
                  ${itemArtHtml(it)}
                  <div>
                    <strong>${esc(it.name)}</strong>
                    <small>${PriceEngine().formatPreciseNumber(it.exaltedValue)} Ex · 24h: ${formatDelta(it.change24hPct)} · 7d: ${formatDelta(it.change7dPct)}</small>
                  </div>
                </div>
                <button type="button" class="mini-btn" data-eco-cmp="${esc(it.key)}">×</button>
              </div>`).join('') || `<div class="hint">${tr('Click "⇄" next to items in Market Explorer to compare up to 4 items side-by-side.', 'Yan yana kıyaslamak için Piyasa tablosunda ⇄ butonuna basarak 4 adede kadar eşya ekleyin.')}</div>`}
          </div>
          <div id="eco-cmp-chart-host" style="margin-top:10px"></div>
        </div>
      </div>
    `;

    if ($('eco-conv-from') && fromItem) $('eco-conv-from').value = fromItem.key;
    if ($('eco-conv-to') && toItem) $('eco-conv-to').value = toItem.key;

    if (cmpItems.length) {
      const seriesList = cmpItems.map(it => {
        const det = state.compareDataMap.get(it.key);
        const pts = (det?.ninjaDailySeries?.length ? det.ninjaDailySeries : det?.gggHourlySeries || []).map(p => ({ tsMs: p.tsMs, val: p.priceExalted }));
        return { name: it.name, points: pts };
      });
      Charts().renderComparisonChart($('eco-cmp-chart-host'), seriesList, { mode: state.compareMode, lang: isTr() ? 'tr' : 'en' });
    }
  }

  function renderIntegrationTab() {
    const el = $('eco-pane-integration');
    if (!el) return;
    const itemsMap = new Map((state.marketView?.items || []).map(x => [x.id, x]));
    const byNameMap = new Map((state.marketView?.items || []).map(x => [x.name.toLowerCase(), x]));
    const ratios = state.marketView?.ratios || {};
    const basket = state.watchlist.craftingBasket || [];

    let totalEx = 0;
    const missingItems = [];
    const rowsHtml = basket.map((b, idx) => {
      const mkt = itemsMap.get(b.id) || byNameMap.get(String(b.name || '').toLowerCase());
      const unitEx = mkt?.exaltedValue;
      const qty = Math.max(1, Number(b.qty) || 1);
      const lineEx = Number.isFinite(unitEx) && unitEx > 0 ? unitEx * qty : null;
      if (lineEx !== null) totalEx += lineEx;
      else missingItems.push(b.name);
      return `
        <tr>
          <td class="eco-item-cell">${itemArtHtml(mkt || b)}<b>${esc(mkt?.name || b.name)}</b></td>
          <td><input type="number" min="1" step="1" class="eco-basket-qty" data-eco-bsk-qty="${idx}" value="${qty}" style="width:60px"></td>
          <td>${unitEx ? PriceEngine().formatAdaptivePrice(unitEx, ratios, state.priceUnit).text : `<span class="text-warn">${tr('Unknown', 'Fiyat Bilinmiyor')}</span>`}</td>
          <td><b>${lineEx !== null ? PriceEngine().formatAdaptivePrice(lineEx, ratios, state.priceUnit).text : '—'}</b></td>
          <td><button type="button" class="mini-btn" data-eco-bsk-del="${idx}">×</button></td>
        </tr>`;
    }).join('');

    const totalFormatted = PriceEngine().formatAdaptivePrice(totalEx, ratios, state.priceUnit);

    el.innerHTML = `
      <div class="eco-two-col">
        <div class="panel">
          <div class="panel-head">
            <h3>${tr('Crafting Basket (Live Material Cost)', 'Crafting Materyal Sepeti')}</h3>
            <button type="button" class="secondary compact-btn" id="eco-bsk-clear">${tr('Clear Basket', 'Sepeti Temizle')}</button>
          </div>
          <table class="eco-mini-table">
            <thead><tr><th>${tr('Material', 'Materyal')}</th><th>${tr('Qty', 'Adet')}</th><th>${tr('Unit Price', 'Birim Fiyat')}</th><th>${tr('Subtotal', 'Toplam')}</th><th></th></tr></thead>
            <tbody>${rowsHtml || `<tr><td colspan="5" class="empty">${tr('Basket empty. Add materials from Market Explorer or Crafting Plans.', 'Sepet boş. Piyasa veya Crafting Lab planlarından materyal ekleyebilirsiniz.')}</td></tr>`}</tbody>
          </table>
          ${basket.length ? `
            <div class="eco-basket-total">
              <strong>${tr('Known Material Cost:', 'Bilinen Materyal Toplamı:')} ${esc(totalFormatted.text)} (${Math.round(totalEx).toLocaleString('en-US')} Ex)</strong>
              ${missingItems.length ? `<div class="text-warn hint">${tr('Incomplete total — missing price for:', 'Eksik fiyat kalemleri (toplama dahil edilmedi):')} ${esc(missingItems.join(', '))}</div>` : ''}
            </div>` : ''}
        </div>

        <div class="panel">
          <div class="panel-head">
            <div>
              <h3>${tr('Loot Filter Tier Recommendations', 'Loot Filter Katman (Tier) Önerileri')}</h3>
              <p class="hint">${tr('High-volume items worth reviewing in your active filter profile. Never modifies rules automatically.', 'Yüksek hacimli piyasa fiyatlarına göre aktif filtrenizde kontrol edilmeye değer eşyalar. Onayınız olmadan değiştirilmez.')}</p>
            </div>
            <button type="button" class="secondary compact-btn" id="eco-refresh-filter-sug">${tr('Scan Filter', 'Filtreyi Tara')}</button>
          </div>
          <div class="eco-fav-list">
            ${(state.filterSuggestions || []).map(s => `
              <div class="eco-fav-row">
                <div class="eco-item-cell" style="flex:1">
                  ${itemArtHtml(s)}
                  <div>
                    <strong>${esc(s.name)}</strong>
                    <small>${PriceEngine().formatAdaptivePrice(s.exaltedValue, ratios, 'adaptive').text} · ${tr('Vol:', 'Hacim:')} ${formatVol(s.volumeExalted, ratios)} · ${tr('Current:', 'Mevcut:')} ${esc(s.currentTier)} → <b>${esc(s.recommendedTier)}</b></small>
                  </div>
                </div>
                <button type="button" class="primary mini-btn" data-eco-apply-tier="${esc(s.name)}" data-eco-rec-tier="${esc(s.recommendedTier)}">${tr('Review in Filter →', 'Filtrede Uygula →')}</button>
              </div>`).join('') || `<div class="empty">${tr('All high-value market items already meet or exceed recommended filter tiers.', 'Yüksek değerli piyasa eşyaları mevcut filtre katmanlarıyla uyumlu görünüyor.')}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderCurrentView() {
    renderHeaderStrip();
    const shell = $('eco-shell');
    if (shell) {
      shell.querySelectorAll('[data-eco-tab]').forEach(b => b.classList.toggle('active', b.dataset.ecoTab === state.activeTab));
      shell.querySelectorAll('.eco-pane').forEach(p => p.classList.toggle('active', p.id === `eco-pane-${state.activeTab}`));
    }
    if (state.activeTab === 'market') renderMarketTab();
    else if (state.activeTab === 'watchlist') renderWatchlistTab();
    else if (state.activeTab === 'tools') renderToolsTab();
    else if (state.activeTab === 'integration') renderIntegrationTab();
  }

  function renderAll() {
    renderCurrentView();
  }

  async function switchLeague(newLeague, forceSync = false) {
    state.league = newLeague;
    state.selectedItemKey = '';
    state.detailData = null;
    state.compareDataMap.clear();
    state.marketView = await root.poeCompanion?.getEconomyState?.(state.league);
    renderAll();
    if (forceSync || !state.marketView?.items?.length || state.marketView?.stale) {
      try {
        const synced = await root.poeCompanion?.syncEconomy?.({ league: state.league, gggHours: 3, force: forceSync });
        if (state.league !== newLeague) return;
        if (synced?.ok) {
          state.marketView = synced;
          await refreshFilterSuggestions();
        }
      } finally {
        if (state.league === newLeague) {
          state.syncProgress = null;
          renderAll();
        }
      }
    }
  }

  async function refreshFilterSuggestions() {
    try {
      const overrides = root.filterWorkspace?.getState?.()?.profiles?.find(p => p.id === root.filterWorkspace?.getState?.()?.activeProfileId)?.itemOverrides || {};
      state.filterSuggestions = await root.poeCompanion?.getEconomyFilterSuggestions?.({ league: state.league, overrides }) || [];
    } catch { state.filterSuggestions = []; }
  }

  function bindEvents() {
    const shell = $('eco-shell');
    if (!shell) return;

    shell.addEventListener('click', async e => {
      const tab = e.target.closest('[data-eco-tab]');
      if (tab) {
        state.activeTab = tab.dataset.ecoTab;
        if (state.activeTab === 'integration') await refreshFilterSuggestions();
        renderAll();
        return;
      }
      const catBtn = e.target.closest('[data-eco-cat]');
      if (catBtn) { state.category = catBtn.dataset.ecoCat; state.pageOffset = 0; renderMarketTab(); return; }
      const srcBtn = e.target.closest('[data-eco-src]');
      if (srcBtn) { state.chartSeriesSource = srcBtn.dataset.ecoSrc; renderMarketTab(); return; }
      const rngBtn = e.target.closest('[data-eco-range]');
      if (rngBtn) { state.chartRange = rngBtn.dataset.ecoRange; renderMarketTab(); return; }
      const cmpModeBtn = e.target.closest('[data-eco-cmpmode]');
      if (cmpModeBtn) { state.compareMode = cmpModeBtn.dataset.ecoCmpmode; renderToolsTab(); return; }

      const favBtn = e.target.closest('[data-eco-fav]');
      if (favBtn) {
        e.stopPropagation();
        const key = favBtn.dataset.ecoFav;
        const item = (state.marketView?.items || []).find(x => x.key === key || x.id === key);
        if (item) {
          const favs = [...(state.watchlist.favorites || [])];
          const idx = favs.findIndex(f => f.id === item.id);
          if (idx >= 0) favs.splice(idx, 1);
          else favs.push({ id: item.id, name: item.name, category: item.category, group: state.watchlist.groups?.[0] || 'Omens', image: item.image });
          await saveWatchlist({ favorites: favs });
          renderAll();
        }
        return;
      }

      const cmpBtn = e.target.closest('[data-eco-cmp]');
      if (cmpBtn) {
        e.stopPropagation();
        const key = cmpBtn.dataset.ecoCmp;
        const idx = state.compareKeys.indexOf(key);
        if (idx >= 0) state.compareKeys.splice(idx, 1);
        else if (state.compareKeys.length < 4) {
          state.compareKeys.push(key);
          const it = (state.marketView?.items || []).find(x => x.key === key);
          if (it && !state.compareDataMap.has(key)) {
            root.poeCompanion?.getEconomyItemDetail?.({ league: state.league, id: it.id, category: it.category, ninjaType: it.ninjaType, detailsId: it.detailsId, name: it.name })
              .then(d => { if (d?.ok) { state.compareDataMap.set(key, d); if (state.activeTab === 'tools') renderToolsTab(); } }).catch(() => {});
          }
        }
        renderAll();
        return;
      }

      const alItemBtn = e.target.closest('[data-eco-alert-item]');
      if (alItemBtn) {
        e.stopPropagation();
        state.alertDraft.itemKey = alItemBtn.dataset.ecoAlertItem;
        state.activeTab = 'watchlist';
        renderAll();
        return;
      }

      const bskBtn = e.target.closest('[data-eco-basket]');
      if (bskBtn) {
        const key = bskBtn.dataset.ecoBasket;
        const item = (state.marketView?.items || []).find(x => x.key === key || x.id === key);
        if (item) addItemToBasket(item, 1);
        return;
      }

      const openRow = e.target.closest('[data-eco-open]');
      if (openRow) {
        state.activeTab = 'market';
        selectItemDetail(openRow.dataset.ecoOpen);
        return;
      }

      const favDel = e.target.closest('[data-eco-fav-del]');
      if (favDel) {
        await saveWatchlist({ favorites: (state.watchlist.favorites || []).filter(f => f.id !== favDel.dataset.ecoFavDel) });
        renderWatchlistTab(); return;
      }
      const favUp = e.target.closest('[data-eco-fav-up]');
      if (favUp) {
        const idx = Number(favUp.dataset.ecoFavUp);
        const favs = [...(state.watchlist.favorites || [])];
        if (idx > 0) { const [x] = favs.splice(idx, 1); favs.splice(idx - 1, 0, x); await saveWatchlist({ favorites: favs }); renderWatchlistTab(); }
        return;
      }
      const alTog = e.target.closest('[data-eco-al-toggle]');
      if (alTog) {
        const alerts = (state.watchlist.alerts || []).map(a => a.id === alTog.dataset.ecoAlToggle ? { ...a, enabled: !a.enabled } : a);
        await saveWatchlist({ alerts }); renderWatchlistTab(); return;
      }
      const alDel = e.target.closest('[data-eco-al-del]');
      if (alDel) {
        await saveWatchlist({ alerts: (state.watchlist.alerts || []).filter(a => a.id !== alDel.dataset.ecoAlDel) });
        renderWatchlistTab(); return;
      }
      const bskDel = e.target.closest('[data-eco-bsk-del]');
      if (bskDel) {
        const b = [...(state.watchlist.craftingBasket || [])];
        b.splice(Number(bskDel.dataset.ecoBskDel), 1);
        await saveWatchlist({ craftingBasket: b }); renderIntegrationTab(); return;
      }

      const applyTierBtn = e.target.closest('[data-eco-apply-tier]');
      if (applyTierBtn) {
        const itemName = applyTierBtn.dataset.ecoApplyTier;
        root.filterWorkspace?.addBaseType?.(itemName);
        return;
      }

      const id = e.target.closest('button')?.id;
      if (id === 'eco-detail-close') { state.selectedItemKey = ''; state.detailData = null; renderMarketTab(); return; }
      if (id === 'eco-show-more') { state.pageOffset += state.pageSize; renderMarketTab(); return; }
      if (id === 'eco-sync-btn') {
        try {
          const synced = await root.poeCompanion?.syncEconomy?.({ league: state.league, gggHours: 4, force: true });
          if (synced?.ok) { state.marketView = synced; await refreshFilterSuggestions(); }
        } finally {
          state.syncProgress = null;
          renderAll();
        }
        return;
      }
      if (id === 'eco-sync-ggg-btn') {
        try {
          const synced = await root.poeCompanion?.syncEconomy?.({ league: state.league, gggHours: 12, force: false });
          if (synced?.ok) { state.marketView = synced; }
        } finally {
          state.syncProgress = null;
          renderAll();
        }
        return;
      }
      if (id === 'eco-sync-cancel') { await root.poeCompanion?.cancelEconomySync?.(); state.syncProgress = null; renderAll(); return; }
      if (id === 'eco-bsk-clear') { await saveWatchlist({ craftingBasket: [] }); renderIntegrationTab(); return; }
      if (id === 'eco-refresh-filter-sug') { await refreshFilterSuggestions(); renderIntegrationTab(); return; }
      if (id === 'eco-conv-swap') {
        const tmp = state.convFromKey; state.convFromKey = state.convToKey; state.convToKey = tmp; renderToolsTab(); return;
      }
      if (id === 'eco-al-add') {
        const itemKey = $('eco-al-item')?.value || state.alertDraft.itemKey;
        const item = (state.marketView?.items || []).find(x => x.key === itemKey || x.id === itemKey) || (state.marketView?.items || [])[0];
        if (!item) return;
        const alerts = [...(state.watchlist.alerts || [])];
        alerts.unshift({
          id: `al_${Date.now()}`,
          league: state.league,
          itemId: item.id,
          itemName: item.name,
          condition: $('eco-al-cond')?.value || 'below',
          threshold: Number($('eco-al-val')?.value) || 1,
          quoteCurrency: $('eco-al-unit')?.value || 'divine',
          cooldownMinutes: 60,
          enabled: true,
          lastTriggered: null,
          lastEvaluatedCursor: ''
        });
        await saveWatchlist({ alerts });
        renderWatchlistTab();
      }
    });

    shell.addEventListener('change', async e => {
      if (e.target.id === 'eco-league-select') { switchLeague(e.target.value, false); return; }
      if (e.target.id === 'eco-lens-select') { state.lens = e.target.value; state.pageOffset = 0; renderMarketTab(); return; }
      if (e.target.id === 'eco-unit-select') { state.priceUnit = e.target.value; renderAll(); return; }
      if (e.target.id === 'eco-sort-select') { state.sortBy = e.target.value; renderMarketTab(); return; }
      if (e.target.id === 'eco-fav-group-filter') { state.favGroupFilter = e.target.value; renderWatchlistTab(); return; }
      if (e.target.id === 'eco-conv-from') { state.convFromKey = e.target.value; renderToolsTab(); return; }
      if (e.target.id === 'eco-conv-to') { state.convToKey = e.target.value; renderToolsTab(); return; }
      const favGrpSel = e.target.closest('[data-eco-fav-grp]');
      if (favGrpSel) {
        const favs = (state.watchlist.favorites || []).map(f => f.id === favGrpSel.dataset.ecoFavGrp ? { ...f, group: favGrpSel.value } : f);
        await saveWatchlist({ favorites: favs }); renderWatchlistTab(); return;
      }
      const bskQty = e.target.closest('[data-eco-bsk-qty]');
      if (bskQty) {
        const b = [...(state.watchlist.craftingBasket || [])];
        const idx = Number(bskQty.dataset.ecoBskQty);
        if (b[idx]) b[idx].qty = Math.max(1, Number(bskQty.value) || 1);
        await saveWatchlist({ craftingBasket: b }); renderIntegrationTab();
      }
    });

    shell.addEventListener('input', e => {
      if (e.target.id === 'eco-search-input') {
        clearTimeout(state.searchDebounceTimer);
        state.searchQuery = e.target.value;
        state.pageOffset = 0;
        state.searchDebounceTimer = setTimeout(() => renderMarketResultsOnly(), 120);
      } else if (e.target.id === 'eco-conv-amt') {
        state.convAmount = Number(e.target.value) || 0;
        renderConvResultOnly();
      }
    });

    root.poeCompanion?.onEconomySyncProgress?.(p => {
      if (p.league === state.league) {
        const isDone = p.running === false || Number(p.progress) >= 100;
        state.syncProgress = isDone ? null : { ...p, running: true };
        renderHeaderStrip();
      }
    });
    root.poeCompanion?.onEconomyAlertsTriggered?.(() => {
      loadWatchlist().then(() => renderAll());
    });
  }

  async function init() {
    if (state.initialized) return;
    state.initialized = true;
    bindEvents();
    try {
      const mktSettings = await root.poeCompanion?.getMarketSettings?.().catch(() => null);
      if (mktSettings?.league) state.league = mktSettings.league;
      state.leagues = await root.poeCompanion?.getEconomyLeagues?.().catch(() => []) || [];
      await loadWatchlist();
      await switchLeague(state.league, false);
    } catch {
      renderAll();
    }
  }

  function reRenderForLanguage() {
    if (!state.initialized) return;
    ['eco-pane-market', 'eco-pane-watchlist', 'eco-pane-tools', 'eco-pane-integration'].forEach(id => {
      const p = $(id);
      if (p) p.innerHTML = '';
    });
    renderAll();
  }

  root.economyWorkspace = {
    init,
    switchLeague,
    importMaterialsFromCrafting,
    reRenderForLanguage,
    getState: () => state
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
