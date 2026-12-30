(function (root) {
  'use strict';

  const HISTORY_KEY = 'poe2-crafting-history-v1';
  const PRICE_CACHE_KEY = 'poe2-crafting-prices-v1';

  const D = () => root.PoeCraftingData;
  const Core = () => root.PoeCraftingCore;
  const Calc = () => root.PoeCraftingCalc;
  const $ = id => document.getElementById(id);
  const isTr = () => root.PoeI18n?.getLanguage?.() === 'tr';
  const tr = (en, trTxt) => (isTr() ? (trTxt || root.PoeI18n?.t?.(en, trTxt) || en) : en);

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const SAMPLE_GREATSWORD = [
    'Item Class: Two Hand Swords',
    'Rarity: Rare',
    'Sorrow Gutter',
    'Greatsword',
    '--------',
    'Item Level: 80',
    'Quality: +20% (augmented)',
    'Sockets: S S',
    '--------',
    '36% increased Physical Damage (rune)',
    '--------',
    '25% increased Melee Strike Range with this weapon (implicit)',
    '--------',
    '48(45-54)% increased Physical Damage',
    '+108(98-123) to Accuracy Rating',
    'Adds 46(34-51) to 74(58-86) Physical Damage',
    'Adds 98(93-119) to 148(142-182) Fire Damage',
    '26(26-28)% increased Attack Speed',
    '+4 to Level of all Melee Skills',
    'Leeches 8.59(8-8.9)% of Physical Damage as Mana (fractured)'
  ].join('\n');

  const quickPresetsByCategory = {
    weapon: ['local_phys_pct', 'local_phys_hybrid_acc', 'local_phys_flat', 'attack_speed', 'gem_melee_skills', 'gem_attack_skills', 'local_crit', 'local_ele_wed'],
    armour: ['max_life', 'defences_pct', 'fire_res', 'cold_res', 'lightning_res', 'chaos_res', 'movement_speed', 'spirit_prefix'],
    jewellery: ['max_life', 'fire_res', 'cold_res', 'lightning_res', 'chaos_res', 'spirit_prefix', 'local_phys_flat', 'crit_bonus_global'],
    jewel: ['jewel_crit', 'jewel_attack_speed', 'jewel_max_life']
  };

  function getPresetIdsForClass(itemClass = '') {
    const lc = String(itemClass || '').toLowerCase();
    if (/jewel/.test(lc)) return quickPresetsByCategory.jewel;
    if (/ring|amulet|belt/.test(lc)) return quickPresetsByCategory.jewellery;
    if (/armour|helm|glove|boot|shield|buckler/.test(lc)) return quickPresetsByCategory.armour;
    return quickPresetsByCategory.weapon;
  }

  function localizedStatusLabel(status) {
    const map = {
      eligible: tr('Eligible', 'Gelebilir'),
      blocked_group: tr('Group Exists', 'Grup Zaten Var'),
      blocked_slots: tr('Slots Full', 'Slot Dolu (Önce Sil)'),
      insufficient_ilvl: tr('Low iLvl', 'iLvl Yetersiz'),
      restricted: tr('Essence / Desecration', 'Essence / Desecration'),
      incompatible_class: tr('Wrong Class', 'Sınıf Uyumsuz'),
      unknown: tr('Trade Stat', 'Trade Statı')
    };
    return map[status] || status;
  }

  function localizedRiskLabel(risk) {
    const map = {
      safe: tr('Safe', 'Güvenli'),
      low: tr('Low Risk', 'Düşük Risk'),
      medium: tr('Medium Risk', 'Orta Risk'),
      high: tr('High Risk', 'Yüksek Risk'),
      irreversible: tr('Irreversible', 'Geri Dönülemez'),
      uncertain: tr('Partial Data', 'Kısmi Veri'),
      inapplicable: tr('Blocked', 'Uygulanamaz')
    };
    return map[risk] || risk;
  }

  const state = {
    initialized: false,
    activeTab: 'analysis',
    itemState: null,
    targets: [],
    tradeStats: [],
    itemIconUrl: '',
    clipFeedback: '',
    budgetAmount: 20,
    budgetUnit: 'divine',
    riskTolerance: 'low_risk',
    allowCorrupt: false,
    priceState: null,
    routesResult: null,
    selectedRouteId: '',
    simState: null,
    simMethodTab: 'currency', // 'currency' | 'essence' | 'desecration'
    simCurrencyId: 'perfect_chaos',
    simOmenIds: ['omen_whittling', 'omen_dextral_erasure'],
    simEssenceId: 'essence_perfect_haste',
    simBoneId: 'preserved_jawbone',
    simStepsLog: [],
    simUndoStack: [],
    simTotalCostExalted: 0,
    mcIterations: 5000,
    mcSeed: 42,
    mcRunning: false,
    mcCancelled: false,
    mcProgress: 0,
    mcResult: null,
    historySessions: [],
    historyFilterStatus: 'all',
    poolFilterAffix: 'any',
    poolFilterStatus: 'all',
    poolQuery: '',
    assumeReplaceSlots: true,
    showIncompatibleMods: false,
    dbQuery: '',
    dbCategory: 'all',
    liveTradeCheckState: null
  };

  const langCode = () => (isTr() ? 'tr' : 'en');

  function getPriceMap() {
    return { ...Calc().DEFAULT_BASELINE_PRICES_EXALTED.prices, ...(state.priceState?.overrides || {}) };
  }

  function getExchangeRatios() {
    const pm = getPriceMap();
    return {
      divine: Number(state.priceState?.ratios?.divineExalted || pm.divine) || 340,
      chaos: Number(state.priceState?.ratios?.chaosExalted || pm.chaos) || 14
    };
  }

  function fmtCost(exaltedAmount) {
    return Calc().formatSmartCurrencyCost(exaltedAmount, getExchangeRatios(), langCode());
  }

  function fmtMatSummary(matId, omens = []) {
    return Calc().formatStepMaterialSummary(matId, omens, getPriceMap(), langCode());
  }

  function loadPersistence() {
    try {
      const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      state.historySessions = Array.isArray(h) ? h : [];
    } catch { state.historySessions = []; }
    try {
      const p = JSON.parse(localStorage.getItem(PRICE_CACHE_KEY) || 'null');
      if (p && typeof p === 'object') state.priceState = p;
    } catch {}
    if (!state.priceState) {
      state.priceState = { league: 'Conquerors of Wraeclast', verified: false, source: 'Baseline Reference', lastUpdated: '', ratios: null, icons: {}, overrides: {} };
    }
    if (!state.priceState.icons) state.priceState.icons = {};
  }

  function saveHistory() { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.historySessions.slice(0, 60))); } catch {} }
  function savePrices() { try { localStorage.setItem(PRICE_CACHE_KEY, JSON.stringify(state.priceState)); } catch {} }

  function resolveItemArtworkUrl(item) {
    const qName = item?.rarity === 'unique' && item?.name ? item.name : (item?.baseType || item?.name || '');
    const real = root.PoeEquipmentIcons?.findItemIcon?.(qName, item?.rarity || '');
    if (real) return real;
    const hint = `${item?.itemClass || ''} ${item?.baseType || ''} ${item?.name || ''}`.trim();
    return root.PoeEquipmentIcons?.getSlotPlaceholderSvg?.(hint) || '';
  }

  const CRAFT_NEUTRAL_SVGS = {
    omen: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.4"/><path d="M14 6l6 4v7c0 3-6 5-6 5s-6-2-6-5v-7l6-4z" fill="#98BDD3" fill-opacity="0.16" stroke="#98BDD3" stroke-width="1.4"/></svg>'),
    essence: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.4"/><path d="M14 5l4.5 6.5L14 23L9.5 11.5L14 5z" fill="#87D4A0" fill-opacity="0.16" stroke="#87D4A0" stroke-width="1.4"/></svg>'),
    desecration: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.4"/><path d="M8 10l6-4 6 4v8l-6 4-6-4z" fill="#E1C27B" fill-opacity="0.16" stroke="#E1C27B" stroke-width="1.4"/></svg>'),
    fallback: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect x="2" y="2" width="24" height="24" rx="4" fill="#121819" stroke="#394147" stroke-width="1.4"/><circle cx="14" cy="14" r="5" fill="#B4C1C9" fill-opacity="0.18" stroke="#B4C1C9" stroke-width="1.4"/></svg>')
  };

  const LOCAL_CRAFT_CURRENCY_BY_ID = {
    transmute: 'transmute.png', greater_transmute: 'greater-orb-of-transmutation.png', perfect_transmute: 'perfect-orb-of-transmutation.png',
    aug: 'aug.png', greater_aug: 'greater-orb-of-augmentation.png', perfect_aug: 'perfect-orb-of-augmentation.png',
    regal: 'regal.png', greater_regal: 'greater-regal-orb.png', perfect_regal: 'perfect-regal-orb.png',
    alch: 'alch.png',
    exalted: 'exalted.png', greater_exalted: 'greater-exalted-orb.png', perfect_exalted: 'perfect-exalted-orb.png',
    chaos: 'chaos.png', greater_chaos: 'greater-chaos-orb.png', perfect_chaos: 'perfect-chaos-orb.png',
    annul: 'annul.png', divine: 'divine.png', fracturing: 'fracturing-orb.png',
    vaal: 'vaal.png', chance: 'chance.png', artificers: 'artificers.png',
    whetstone: 'whetstone.png', scrap: 'scrap.png', etcher: 'etcher.png', bauble: 'bauble.png',
    hinekora_lock: 'hinekoras-lock.png', mirror: 'mirror.png'
  };

  function getAssetForMat(id) {
    if (LOCAL_CRAFT_CURRENCY_BY_ID[id]) return `../assets/currency/${LOCAL_CRAFT_CURRENCY_BY_ID[id]}`;
    const cur = D().CURRENCIES.find(c => c.id === id);
    if (cur?.asset) return cur.asset;
    const cachedIcons = state.priceState?.icons || {};
    if (cachedIcons[id]) return cachedIcons[id];
    const om = D().OMENS.find(o => o.id === id);
    if (om?.name && cachedIcons[om.name.toLowerCase()]) return cachedIcons[om.name.toLowerCase()];
    const ess = D().ESSENCES.find(e => e.id === id);
    if (ess?.name && cachedIcons[ess.name.toLowerCase()]) return cachedIcons[ess.name.toLowerCase()];
    const bone = D().DESECRATION_MATERIALS.find(b => b.id === id);
    if (bone?.name && cachedIcons[bone.name.toLowerCase()]) return cachedIcons[bone.name.toLowerCase()];
    if (/omen|whittling|erasure|exaltation|annul|light|coronation|crystallisation|necromancy|echoes|corruption|sanctif|recomb|blessed|chance/i.test(id)) {
      return CRAFT_NEUTRAL_SVGS.omen;
    }
    if (/essence/i.test(id)) return CRAFT_NEUTRAL_SVGS.essence;
    if (/jawbone|rib|collarbone|cranium/i.test(id)) return CRAFT_NEUTRAL_SVGS.desecration;
    return CRAFT_NEUTRAL_SVGS.fallback;
  }

  async function refreshExchangeRates(force = false) {
    const lg = $('market-league')?.value || state.priceState?.league || 'Conquerors of Wraeclast';
    const ageMs = state.priceState?.lastUpdated ? (Date.now() - Date.parse(state.priceState.lastUpdated)) : Infinity;
    if (!force && state.priceState?.verified && state.priceState?.league === lg && ageMs < 15 * 60 * 1000 && Object.keys(state.priceState.icons || {}).length > 20) {
      return;
    }
    try {
      const res = await root.poeCompanion?.getExchangeRates?.(lg);
      if (res?.ok) {
        state.priceState = {
          ...state.priceState,
          league: res.league,
          source: res.source,
          verified: true,
          lastUpdated: res.lastUpdated || new Date().toISOString(),
          ratios: res.ratios || state.priceState?.ratios || null,
          icons: { ...(state.priceState?.icons || {}), ...(res.icons || {}) },
          overrides: { ...(state.priceState?.overrides || {}), ...(res.rates || {}) }
        };
        savePrices();
        recomputeRoutes();
        renderAll();
      }
    } catch {}
  }

  async function loadFromClipboardFast() {
    try {
      const txt = await root.poeCompanion?.readClipboardText?.();
      if (!txt || !txt.trim()) {
        state.clipFeedback = tr('Clipboard is empty — hover item in PoE 2 and press Ctrl+C first.', 'Pano boş — PoE 2\'de eşya üzerinde Ctrl+C yapın.');
        renderHeader();
        return false;
      }
      if (!/(?:Rarity:|Item Class:|--------)/i.test(txt)) {
        state.clipFeedback = tr('Clipboard text is not a valid PoE 2 item copy.', 'Panodaki metin geçerli bir PoE 2 eşya kopyası değil.');
        renderHeader();
        return false;
      }
      state.clipFeedback = tr('✓ Loaded from clipboard', '✓ Panodan yüklendi');
      loadItemIntoWorkspace(txt, 'clipboard');
      state.activeTab = 'analysis';
      renderAll();
      return true;
    } catch {
      state.clipFeedback = tr('Could not read clipboard.', 'Pano okunamadı.');
      renderHeader();
      return false;
    }
  }

  function loadItemIntoWorkspace(input, sourceType = 'clipboard') {
    state.itemState = Core().parseCraftingItem(input, sourceType);
    for (const m of Core().getAllExplicitMods(state.itemState)) {
      if (m.fractured) m.plannerTag = 'keep';
    }
    state.simState = Calc().cloneState(state.itemState);
    state.simStepsLog = [];
    state.simUndoStack = [];
    state.simTotalCostExalted = 0;
    state.mcResult = null;
    state.routesResult = null;
    state.liveTradeCheckState = null;

    const preResolved = (input && typeof input === 'object' && input.icon && !/\/(?:SkillIcons|passives)\//i.test(input.icon) ? input.icon : '')
      || root.__poeGetResolvedItemIcon?.(state.itemState)
      || '';
    state.itemIconUrl = preResolved || resolveItemArtworkUrl(state.itemState);

    if ((!preResolved || /assets\/gear\//.test(preResolved)) && root.poeCompanion?.resolveBuildIcons && state.itemState.baseType) {
      const queries = [];
      if (state.itemState.rarity === 'unique' && state.itemState.name) {
        queries.push({ name: state.itemState.name, kind: 'unique' });
      }
      queries.push({ name: state.itemState.baseType, kind: 'base' });
      root.poeCompanion.resolveBuildIcons(queries).then(res => {
        const iconsMap = res?.icons || res || {};
        const keyUnique = state.itemState.name?.toLowerCase();
        const keyBase = state.itemState.baseType?.toLowerCase();
        const candidates = [
          state.itemState.rarity === 'unique' ? iconsMap[keyUnique] : '',
          iconsMap[keyBase],
          res?.[state.itemState.name],
          res?.[state.itemState.baseType]
        ].filter(u => u && !/\/(?:SkillIcons|passives)\//i.test(String(u)));
        const hit = candidates[0] || '';
        if (hit) {
          state.itemIconUrl = hit;
          renderHeader();
          if (state.activeTab === 'simulator') renderSimulatorView();
        }
      }).catch(() => {});
    }

    recomputeRoutes();
    renderAll();
  }

  function recomputeRoutes() {
    if (!state.itemState) return;
    const priceMap = getPriceMap();
    const divRate = Number(priceMap.divine) || 180;
    const chaosRate = Number(priceMap.chaos) || 3;
    const mult = state.budgetUnit === 'divine' ? divRate : (state.budgetUnit === 'chaos' ? chaosRate : 1);
    const budgetExalted = Number(state.budgetAmount) > 0 ? Number(state.budgetAmount) * mult : null;

    state.routesResult = Calc().findCraftingRoutes(state.itemState, state.targets, {
      budgetExalted,
      priceOverrides: state.priceState?.overrides || {},
      riskTolerance: state.riskTolerance,
      allowCorrupt: state.allowCorrupt
    });
    if (state.routesResult.routes.length && !state.routesResult.routes.some(r => r.id === state.selectedRouteId)) {
      state.selectedRouteId = state.routesResult.routes[0].id;
    }
  }

  function renderHeader() {
    const hero = $('craft-item-hero');
    if (!hero || !state.itemState) return;
    const it = state.itemState;
    const badges = [];
    badges.push(`<span class="badge">${esc(it.itemClass)}</span>`);
    badges.push(`<span class="badge no-i18n">${esc(it.rarity.toUpperCase())} · iLvl ${it.itemLevel}</span>`);
    if (it.quality > 0) badges.push(`<span class="badge no-i18n">Q${it.quality}%</span>`);
    if (it.sockets > 0) badges.push(`<span class="badge no-i18n">${it.sockets} Sockets</span>`);
    if (it.runes.length) badges.push(`<span class="craft-flag flag-sanc">${it.runes.length} Rune</span>`);
    if (it.states.fractured) badges.push(`<span class="craft-flag flag-frac">Fractured</span>`);
    if (it.states.desecrated) badges.push(`<span class="craft-flag flag-desec">Desecrated</span>`);
    if (it.states.corrupted) badges.push(`<span class="craft-flag flag-corr">Corrupted</span>`);
    if (it.states.mirrored) badges.push(`<span class="craft-flag flag-corr">Mirrored</span>`);

    const ratios = getExchangeRatios();
    const rateLine = ratios.chaos > 1.2
      ? `1 Divine ≈ ${Number(ratios.divine / ratios.chaos).toFixed(1)} Chaos ≈ ${Math.round(ratios.divine)} Exalted (1 Chaos ≈ ${ratios.chaos} Ex)`
      : `1 Divine ≈ ${Math.round(ratios.divine)} Exalted`;
    const openDesc = `Prefixes ${it.prefixes.length}/${it.slotLimits.maxPrefixes} · Suffixes ${it.suffixes.length}/${it.slotLimits.maxSuffixes}`;
    const fallbackHero = resolveItemArtworkUrl(it);
    hero.innerHTML = `
      <div class="craft-hero-left">
        <img class="craft-hero-img" referrerpolicy="no-referrer" src="${esc(state.itemIconUrl || fallbackHero)}" alt="" onerror="this.onerror=null;this.src='${esc(fallbackHero)}'">
        <div class="craft-hero-meta">
          <div class="craft-hero-title">
            <strong class="lf-canonical no-i18n">${esc(it.displayPrimary || it.baseType)}</strong>
            ${it.displaySecondary ? `<small class="no-i18n">${esc(it.displaySecondary)}</small>` : ''}
          </div>
          <div class="craft-hero-badges">${badges.join('')}</div>
          <div class="hint no-i18n">${esc(openDesc)} · ${esc(rateLine)} · ${tr('Dataset:', 'Veritabanı:')} ${D().DATASET_MANIFEST.datasetVersion}${state.clipFeedback ? ` · <span style="color:var(--gold2);font-weight:700">${esc(state.clipFeedback)}</span>` : ''}</div>
        </div>
      </div>
      <div class="craft-hero-actions">
        <button type="button" class="primary compact-btn" id="craft-load-clip-btn" title="${tr('Copy item in PoE 2 with Ctrl+C, then click here to load instantly', 'PoE 2\'de eşyaya Ctrl+C yapıp buraya tıklayın, anında yüklensin')}">${tr('Load Clipboard (Ctrl+C)', 'Panodan Yükle (Ctrl+C)')}</button>
        <button type="button" class="secondary compact-btn" id="craft-paste-modal-btn">${tr('Paste Text', 'Metinle Aktar')}</button>
        <button type="button" class="secondary compact-btn" id="craft-manual-modal-btn">${tr('Create Base', 'Taban Oluştur')}</button>
        <button type="button" class="secondary compact-btn" id="craft-sample-btn">${tr('Sample Weapon', 'Örnek Silah')}</button>
      </div>
    `;
  }

  function renderModRow(mod, whittleSet) {
    const isWhittleTarget = whittleSet.has(mod.id);
    const originBadge = mod.origin !== 'Explicit' ? `<span class="craft-origin-pill origin-${mod.origin.toLowerCase()} no-i18n">${esc(mod.origin)}</span>` : '';
    const rollRangeTxt = mod.rollRanges?.length
      ? `[${mod.rollRanges.map(r => `${r[0]}–${r[1]}`).join(' / ')}]`
      : '';
    const groupDisplay = mod.modGroup.startsWith('UnknownGroup_') ? tr('Unclassified Group', 'Özel Stat Grubu') : mod.modGroup;
    const tagSel = mod.fractured
      ? `<span class="craft-locked-badge">${tr('🔒 Locked (Fractured)', '🔒 Kilitli (Fractured)')}</span>`
      : `
        <select class="craft-mod-tag-sel tag-${esc(mod.plannerTag)}" data-craft-mod-tag="${esc(mod.id)}" aria-label="${esc(mod.text)}">
          <option value="keep_unset" ${mod.plannerTag === 'keep_unset' ? 'selected' : ''}>${tr('Neutral', 'Nötr')}</option>
          <option value="keep" ${mod.plannerTag === 'keep' ? 'selected' : ''}>🔒 ${tr('Keep (Planner)', 'Koru (Plan)')}</option>
          <option value="replace" ${mod.plannerTag === 'replace' ? 'selected' : ''}>⇄ ${tr('Replace', 'Değiştir')}</option>
          <option value="upgrade" ${mod.plannerTag === 'upgrade' ? 'selected' : ''}>↑ ${tr('Upgrade Tier', 'Yükselt')}</option>
          <option value="ignore" ${mod.plannerTag === 'ignore' ? 'selected' : ''}>• ${tr('Ignore', 'Önemsiz')}</option>
        </select>`;
    return `
      <div class="craft-mod-row ${mod.plannerTag === 'keep' || mod.fractured ? 'is-keep' : ''} ${mod.plannerTag === 'replace' ? 'is-replace' : ''}">
        <div class="craft-mod-main">
          <div class="craft-mod-text no-i18n">${esc(mod.text)} ${originBadge} ${isWhittleTarget ? `<span class="craft-whittle-pill" title="Lowest Modifier Level target for Omen of Whittling">Whittling (mLvl ${mod.modLevel})</span>` : ''}</div>
          <div class="craft-mod-sub no-i18n">
            <span>${esc(mod.tier)}${Number.isFinite(mod.modLevel) ? ` · mLvl ${mod.modLevel}` : ''}</span>
            ${rollRangeTxt ? `<span>Roll ${esc(rollRangeTxt)}</span>` : ''}
            <span>${esc(groupDisplay)}</span>
          </div>
        </div>
        <div class="craft-mod-ctrl">${tagSel}</div>
      </div>`;
  }

  function renderAnalysisView() {
    const el = $('craft-pane-analysis');
    if (!el || !state.itemState) return;
    const lg = langCode();
    const it = state.itemState;
    const matrix = Core().evaluateCraftability(it);
    const wt = Core().getWhittlingTargets(it);
    const whittleSet = new Set((wt.targets || []).map(t => t.id));
    const decision = Calc().buildDecisionSummary(it, state.targets, getPriceMap(), { lang: lg });
    const conf = Calc().computeConfidenceBreakdown(it, null, state.priceState, { lang: lg });

    const openPrefRows = Array.from({ length: it.openPrefixes }, () => `<div class="craft-mod-row is-empty"><span class="hint">${tr('Empty Prefix Slot — Open for Exalt / Desecration', 'Boş Prefix Slotu — Exalt / Desecration için uygun')}</span></div>`).join('');
    const openSufRows = Array.from({ length: it.openSuffixes }, () => `<div class="craft-mod-row is-empty"><span class="hint">${tr('Empty Suffix Slot — Open for Exalt / Desecration', 'Boş Suffix Slotu — Exalt / Desecration için uygun')}</span></div>`).join('');

    const opCard = res => `
      <div class="craft-op-badge status-${esc(res.eligibility)} risk-${esc(res.riskLevel)}">
        <div class="craft-op-top">
          <img src="${esc(getAssetForMat(res.operation?.id || res.essence?.id || res.bone?.id))}" alt="">
          <strong class="no-i18n">${esc(res.operation?.name || res.essence?.name || res.bone?.name)}</strong>
          <span>${esc(localizedRiskLabel(res.riskLevel))}</span>
        </div>
        <small>${esc(res.reason)}</small>
      </div>`;

    el.innerHTML = `
      <div class="craft-analysis-grid">
        <div class="craft-inspector-col">
          <div class="craft-panel">
            <div class="craft-panel-head">
              <div>
                <h3>${tr('Item Structure & Affix Inspector', 'Eşya Yapısı & Prefix/Suffix Denetçisi')}</h3>
                <p class="hint">${tr('Runes, Implicits, and Fractured mods stay strictly separated from craftable Prefixes & Suffixes.', 'Rune, Implicit ve Fractured statlar işlenebilir Prefix/Suffix havuzundan kesin olarak ayrı tutulur.')}</p>
              </div>
              <div class="craft-bulk-prot">
                <button type="button" class="secondary mini-btn" id="craft-keep-pre">${tr('Keep Prefixes', 'Prefixleri Koru')}</button>
                <button type="button" class="secondary mini-btn" id="craft-keep-suf">${tr('Keep Suffixes', 'Suffixleri Koru')}</button>
                <button type="button" class="secondary mini-btn" id="craft-clear-tags">${tr('Clear Locks', 'Kilitleri Aç')}</button>
              </div>
            </div>

            ${(it.runes.length || it.implicits.length || it.enchantments.length) ? `
              <div class="craft-noncraft-grid">
                ${it.runes.length ? `
                  <div class="craft-affix-block craft-sub-card">
                    <div class="craft-affix-head"><strong>${tr('Runes / Socket Augments', 'Rune / Soket Etkileri')}</strong><small>${tr('Safe (Socketable)', 'Güvenli (Soket)')}</small></div>
                    ${it.runes.map(m => `<div class="craft-mod-sub-pill no-i18n">◆ ${esc(m.text)}</div>`).join('')}
                  </div>` : ''}
                ${(it.implicits.length || it.enchantments.length) ? `
                  <div class="craft-affix-block craft-sub-card">
                    <div class="craft-affix-head"><strong>${tr('Implicits & Base Enchants', 'Taban Implicit & Büyüler')}</strong><small>${tr('Immune to Chaos/Annul', 'Chaos/Annul Dokunmaz')}</small></div>
                    ${[...it.implicits, ...it.enchantments].map(m => `<div class="craft-mod-sub-pill no-i18n">◈ ${esc(m.text)}</div>`).join('')}
                  </div>` : ''}
              </div>` : ''}

            <div class="craft-affix-block">
              <div class="craft-affix-head">
                <strong class="no-i18n">Prefixes (${it.prefixes.length} / ${it.slotLimits.maxPrefixes})</strong>
                <small class="hint">${it.openPrefixes} ${tr('open', 'boş')}</small>
              </div>
              ${it.prefixes.map(m => renderModRow(m, whittleSet)).join('')}${openPrefRows}
            </div>

            <div class="craft-affix-block">
              <div class="craft-affix-head">
                <strong class="no-i18n">Suffixes (${it.suffixes.length} / ${it.slotLimits.maxSuffixes})</strong>
                <small class="hint">${it.openSuffixes} ${tr('open', 'boş')}</small>
              </div>
              ${it.suffixes.map(m => renderModRow(m, whittleSet)).join('')}${openSufRows}
            </div>

            ${it.unclassifiedMods.length ? `
              <div class="craft-affix-block">
                <div class="craft-affix-head"><strong>${tr('Unclassified Modifiers', 'Sınıflandırılamayan Modlar')} (${it.unclassifiedMods.length})</strong></div>
                ${it.unclassifiedMods.map(m => renderModRow(m, whittleSet)).join('')}
              </div>` : ''}
          </div>
        </div>

        <aside class="craft-assistant-col">
          <div class="craft-panel">
            <h3>${tr('Crafting Decision Assistant', 'Crafting Karar Asistanı')}</h3>
            <div class="craft-cap-pills">
              <span class="pill ${matrix.canAddPrefix ? 'green' : ''}">Prefix +: ${matrix.canAddPrefix ? tr('Yes', 'Evet') : tr('Full', 'Dolu')}</span>
              <span class="pill ${matrix.canAddSuffix ? 'green' : ''}">Suffix +: ${matrix.canAddSuffix ? tr('Yes', 'Evet') : tr('Full', 'Dolu')}</span>
              <span class="pill ${matrix.canDesecrate ? 'green' : ''}">Desecrate: ${matrix.canDesecrate ? tr('Yes', 'Evet') : tr('No', 'Hayır')}</span>
              <span class="pill ${matrix.canCorrupt ? 'green' : ''}">Vaal: ${matrix.canCorrupt ? tr('Yes', 'Evet') : tr('No', 'Hayır')}</span>
            </div>
            ${(() => {
              const allExp = Core().getAllExplicitMods(it);
              const fracCount = allExp.filter(m => m.fractured).length;
              const planKeepCount = allExp.filter(m => !m.fractured && m.plannerTag === 'keep').length;
              const mutableCount = allExp.length - fracCount - planKeepCount;
              return `
                <div class="craft-scope-box">
                  <div class="craft-scope-row">
                    <span>🔒 <b>${tr('Fractured (Real Lock)', 'Fractured (Gerçek Kilit)')}:</b> ${fracCount}</span>
                    <span>📌 <b>${tr('Planner Keep', 'Plan "Koru"')}:</b> ${planKeepCount}</span>
                    <span>⇄ <b>${tr('Mutable', 'Değişebilir')}:</b> ${mutableCount}</span>
                  </div>
                  <p class="craft-scope-note">${tr('Scope: Risk and route estimates use verified PoE 2 affix rules and local tag weights; "Keep" marks planner intent only, while Fractured locks mods in-game.', 'Kapsam: Risk ve rota tahminleri PoE 2 affix kuralları ve ağırlıklarına dayanır; "Koru" yalnızca planlama hedefidir, oyunda kalıcı kilit sadece Fractured statlarda geçerlidir.')}</p>
                </div>`;
            })()}
            ${decision.strengths.length ? `<ul class="craft-list good">${decision.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
            ${decision.weaknesses.length ? `<ul class="craft-list warn">${decision.weaknesses.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
            <b>${tr('Next Steps', 'Önerilen Adımlar')}</b>
            <ul class="craft-list">${decision.recommendations.map(r => `<li>${esc(r)}</li>`).join('')}</ul>

            <div class="divider"></div>
            <h4>${tr('6-Axis Data Confidence', '6 Eksenli Veri Güvenilirliği')}</h4>
            <div class="craft-conf-grid">
              <div><small>${tr('Item Parsing', 'Eşya Ayrıştırma')}</small><b class="no-i18n">${esc(conf.itemParseCoverage)}</b></div>
              <div><small>${tr('Tier / Range', 'Tier / Aralık')}</small><b class="no-i18n">${esc(conf.tierRangeVerification)}</b></div>
              <div><small>${tr('Weights', 'Ağırlık Verisi')}</small><b class="no-i18n">${esc(conf.weightDataStatus)}</b></div>
              <div><small>${tr('Market Prices', 'Fiyat Durumu')}</small><b class="no-i18n">${esc(conf.priceStatus)}</b></div>
            </div>

            <div class="divider"></div>
            <h4>${tr('Currency Eligibility', 'Currency Uyumluluğu')}</h4>
            <div class="craft-op-list">
              ${matrix.currencies.filter(c => ['exalted', 'perfect_exalted', 'chaos', 'greater_chaos', 'perfect_chaos', 'annul', 'divine', 'fracturing', 'vaal'].includes(c.operation.id)).map(opCard).join('')}
            </div>
            <div class="actions left-actions">
              <button type="button" class="primary compact-btn" id="craft-goto-targets">${tr('Select Target Modifiers →', 'Hedef Statları Seç →')}</button>
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  function buildTargetsPoolRowsHtml() {
    if (!state.itemState) return '';
    const pool = Core().computeModifierPool(state.itemState, {
      affixType: state.poolFilterAffix,
      showIncompatible: state.showIncompatibleMods,
      assumeReplaceSlots: state.assumeReplaceSlots,
      tradeStats: state.tradeStats,
      includeTradeStats: Boolean(state.poolQuery.trim())
    });

    const q = state.poolQuery.trim().toLowerCase();
    const filtered = pool.filter(m => {
      if (state.poolFilterStatus !== 'all' && m.status !== state.poolFilterStatus) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.modGroup.toLowerCase().includes(q) && !(m.tags || []).some(t => t.includes(q))) return false;
      return true;
    }).slice(0, 75);

    return `
      <div class="craft-pool-head">
        <span>${tr('Modifier & Tiers on iLvl ' + state.itemState.itemLevel, 'Modifier ve iLvl ' + state.itemState.itemLevel + ' Tier Aralığı')}</span>
        <span>${tr('Slot', 'Tür')}</span>
        <span>${tr('Tier Bounds', 'Gelebilecek Tier')}</span>
        <span>${tr('Status', 'Durum')}</span>
        <span>${tr('Target Action', 'Hedef Ekle')}</span>
      </div>
      ${filtered.map(m => {
        const bestT = m.eligibleTiers?.[0] || m.allTiers?.[0];
        const perfChaosCount = (m.eligibleTiers || []).filter(t => t.modLevel >= 50).length;
        const tierSpan = m.eligibleTiers?.length
          ? `T1–T${m.eligibleTiers[m.eligibleTiers.length - 1].tier} (${perfChaosCount} ≥ mLvl 50)`
          : (bestT ? `T${bestT.tier} (iLvl ${bestT.minIlvl})` : 'Catalogue');
        const isAdded = state.targets.some(t => t.familyId === m.familyId);
        return `
          <div class="craft-pool-row st-${esc(m.status)}">
            <div>
              <strong class="no-i18n">${esc(m.name)}</strong>
              <small class="hint no-i18n">${esc(m.modGroup)} · Weight: ${m.weight ? `${m.weight} (${m.weightStatus})` : m.weightStatus}</small>
              ${m.reason ? `<small class="craft-reason">${esc(m.reason)}</small>` : ''}
            </div>
            <span class="badge no-i18n">${m.affixType === 'prefix' ? 'Prefix' : (m.affixType === 'suffix' ? 'Suffix' : m.affixType)}</span>
            <span class="no-i18n">${esc(tierSpan)}</span>
            <span class="craft-status-pill st-${esc(m.status)}">${esc(localizedStatusLabel(m.status))}</span>
            <div class="craft-pool-act">
              <select class="craft-tier-floor-sel" id="craft-tf-${esc(m.familyId)}">
                <option value="">${tr('Any Tier', 'Her Tier')}</option>
                <option value="3">T3+</option>
                <option value="2">T2+</option>
                <option value="1">T1</option>
              </select>
              <button type="button" class="${isAdded ? 'secondary' : 'primary'} mini-btn" data-craft-add-target="${esc(m.familyId)}" data-craft-target-name="${esc(m.name)}" data-craft-target-affix="${esc(m.affixType)}" data-craft-target-group="${esc(m.modGroup)}" ${m.status === 'incompatible_class' ? 'disabled' : ''}>
                ${isAdded ? `✓ ${tr('Added', 'Eklendi')}` : `+ ${tr('Target', 'Seç')}`}
              </button>
            </div>
          </div>`;
      }).join('') || `<div class="empty">${tr('No modifiers matched your filters.', 'Filtrelere uyan modifier bulunamadı.')}</div>`}
    `;
  }

  function renderTargetsPoolOnly() {
    const host = $('craft-pool-table-host');
    if (host) host.innerHTML = buildTargetsPoolRowsHtml();
    else renderTargetsView();
  }

  function renderTargetsView() {
    const el = $('craft-pane-targets');
    if (!el || !state.itemState) return;
    const presetIds = getPresetIdsForClass(state.itemState.itemClass);
    const presetObjs = presetIds.map(id => D().MODIFIER_FAMILIES.find(f => f.familyId === id)).filter(Boolean);

    el.innerHTML = `
      <div class="craft-targets-layout">
        <div class="craft-panel">
          <div class="craft-panel-head">
            <div>
              <h3>${tr('Step 1 — Pick Desired Target Modifiers', '1. Adım — İstenen Hedef Statları Seçin')} (${state.targets.length})</h3>
              <p class="hint">${tr('Quickly tap popular modifiers for this item class or search below. Use Replace tags on unwanted mods so openable slots show cleanly.', 'Bu eşya sınıfı için popüler hedefleri tek tıkla ekleyin veya aşağıdan arayın. İstenmeyen statları "Değiştir" yaparsanız boşalacak slotlar da hesaplanır.')}</p>
            </div>
            <div class="actions" style="margin:0">
              <button type="button" class="secondary compact-btn" id="craft-send-filter-btn">${tr('Add Base to Loot Filter', 'Tabanı Loot Filter\'a Ekle')}</button>
              <button type="button" class="primary compact-btn" id="craft-goto-plans">${tr('Calculate Crafting Plans →', 'Crafting Planlarını Hesapla →')}</button>
            </div>
          </div>
          <div class="craft-quick-presets">
            <span class="hint">${tr('Quick Presets:', 'Hızlı Seçim:')}</span>
            ${presetObjs.map(f => {
              const active = state.targets.some(t => t.familyId === f.familyId);
              return `<button type="button" class="preset-chip ${active ? 'active' : ''}" data-craft-toggle-preset="${esc(f.familyId)}">${active ? '✓ ' : '+ '}${esc(f.name)} <small>(${f.affixType === 'prefix' ? 'P' : 'S'})</small></button>`;
            }).join('')}
          </div>
          <div class="craft-target-chips">
            ${state.targets.map((t, idx) => `
              <div class="craft-target-chip">
                <span class="no-i18n">[${esc(t.affixType.toUpperCase())}] <b>${esc(t.name)}</b> ${t.maxTierNum ? `(T${t.maxTierNum}+)` : `(${tr('Any Tier', 'Her Tier')})`}</span>
                <button type="button" class="mini-x" data-craft-rem-target="${idx}" title="Remove">×</button>
              </div>`).join('')}
          </div>
        </div>

        <div class="craft-panel">
          <div class="craft-pool-toolbar">
            <input type="search" id="craft-pool-search" value="${esc(state.poolQuery)}" placeholder="${tr('Search modifier, group or tag (e.g. Physical, Attack Speed, Melee)...', 'Stat, grup veya etiket ara (ör. Physical, Attack Speed, Melee)...')}">
            <select id="craft-pool-affix">
              <option value="any" ${state.poolFilterAffix === 'any' ? 'selected' : ''}>${tr('Prefix & Suffix', 'Prefix & Suffix')}</option>
              <option value="prefix" ${state.poolFilterAffix === 'prefix' ? 'selected' : ''}>${tr('Prefixes Only', 'Yalnızca Prefix')}</option>
              <option value="suffix" ${state.poolFilterAffix === 'suffix' ? 'selected' : ''}>${tr('Suffixes Only', 'Yalnızca Suffix')}</option>
            </select>
            <select id="craft-pool-status">
              <option value="all" ${state.poolFilterStatus === 'all' ? 'selected' : ''}>${tr('All Statuses', 'Tüm Durumlar')}</option>
              <option value="eligible" ${state.poolFilterStatus === 'eligible' ? 'selected' : ''}>${tr('Eligible Only', 'Sadece Gelebilenler')}</option>
              <option value="blocked_group" ${state.poolFilterStatus === 'blocked_group' ? 'selected' : ''}>${tr('Group Already Exists', 'Grup Zaten Var')}</option>
              <option value="restricted" ${state.poolFilterStatus === 'restricted' ? 'selected' : ''}>${tr('Essence / Desecration', 'Essence / Desecration')}</option>
            </select>
            <label class="lf-check-inline"><input type="checkbox" id="craft-assume-replace" ${state.assumeReplaceSlots ? 'checked' : ''}> ${tr('Count Replace Slots as Openable', 'Değiştirilecek Slotları Açılabilir Say')}</label>
            <label class="lf-check-inline"><input type="checkbox" id="craft-show-incompat" ${state.showIncompatibleMods ? 'checked' : ''}> ${tr('Show Other Classes', 'Uyumsuz Sınıfları Göster')}</label>
          </div>

          <div class="craft-pool-table" id="craft-pool-table-host">
            ${buildTargetsPoolRowsHtml()}
          </div>
        </div>
      </div>
    `;
  }

  function renderPlansView() {
    const el = $('craft-pane-plans');
    if (!el || !state.itemState) return;
    if (!state.routesResult) recomputeRoutes();
    const res = state.routesResult || { routes: [], searchScope: 'Bounded Heuristic Search' };
    const selected = res.routes.find(r => r.id === state.selectedRouteId) || res.routes[0] || null;
    const priceMap = getPriceMap();
    const divRate = Number(priceMap.divine) || 180;

    el.innerHTML = `
      <div class="craft-plans-top craft-panel">
        <div class="craft-plan-controls">
          <label>${tr('Budget', 'Bütçe')}
            <div class="craft-budget-row">
              <input type="number" id="craft-budget-amt" min="0" step="any" value="${state.budgetAmount}">
              <select id="craft-budget-unit">
                <option value="divine" ${state.budgetUnit === 'divine' ? 'selected' : ''}>Divine</option>
                <option value="exalted" ${state.budgetUnit === 'exalted' ? 'selected' : ''}>Exalted</option>
                <option value="chaos" ${state.budgetUnit === 'chaos' ? 'selected' : ''}>Chaos</option>
              </select>
            </div>
          </label>
          <label>${tr('Risk Policy', 'Risk Politikası')}
            <select id="craft-risk-policy">
              <option value="safe" ${state.riskTolerance === 'safe' ? 'selected' : ''}>${tr('Safe Only (Zero Keep-Mod Risk)', 'Yalnızca Güvenli (Koru Kilidine Risk Yok)')}</option>
              <option value="low_risk" ${state.riskTolerance === 'low_risk' ? 'selected' : ''}>${tr('Allow Multi-Omen Chaos & Targeted Annul', 'Çoklu Omen Chaos & Hedefli Annul İzni')}</option>
              <option value="allow_all" ${state.riskTolerance === 'allow_all' ? 'selected' : ''}>${tr('Allow High Risk', 'Yüksek Riske İzin Ver')}</option>
            </select>
          </label>
          <div class="craft-plan-btns">
            <button type="button" class="primary compact-btn" id="craft-recalc-routes">${tr('Recalculate Plans', 'Planları Yenile')}</button>
            <button type="button" class="secondary compact-btn" id="craft-fetch-prices">${tr('Refresh Exchange Rates', 'Borsa Kurlarını Çek')}</button>
            <button type="button" class="secondary compact-btn" id="craft-trade-compare-btn">${tr('Compare vs Live Trade ↗', 'Canlı Trade ile Karşılaştır ↗')}</button>
          </div>
        </div>
        <div class="hint no-i18n">${esc(res.searchScope)} · Divine ≈ ${divRate} Exalted (${esc(state.priceState?.source || 'Baseline')})</div>
      </div>

      ${res.blockedReason ? `<div class="craft-panel"><p class="text-warn">${esc(res.blockedReason)}</p></div>` : ''}

      <div class="craft-plans-grid">
        <div class="craft-panel">
          <h3>${tr('Candidate Crafting Routes', 'Aday Crafting Planları')} (${res.routes.length})</h3>
          <div class="craft-route-list">
            ${res.routes.map(r => {
              const m = r.metrics;
              const active = selected?.id === r.id;
              return `
                <button type="button" class="craft-route-card ${active ? 'active' : ''} ${m.exceedsBudget ? 'over-budget' : ''}" data-craft-route="${esc(r.id)}">
                  <div class="craft-route-head">
                    <strong class="no-i18n">${esc(r.title)}</strong>
                    ${m.exceedsBudget ? `<span class="craft-status-pill st-blocked_slots">${tr('Over Budget', 'Bütçe Üstü')}</span>` : `<span class="craft-status-pill st-eligible">${tr('Within Budget', 'Bütçe İçi')}</span>`}
                  </div>
                  <div class="craft-route-stats no-i18n">
                    <span>${tr('Hit:', 'İsabet:')} <b>${((m.successProb || 0) * 100).toFixed(1)}%</b></span>
                    <span>${tr('Keep Safe:', 'Koru Güvenliği:')} <b>${((m.keepSurviveProb || 1) * 100).toFixed(0)}%</b></span>
                    <span>${tr('Step:', 'Adım:')} <b>${esc(fmtCost(m.singleStepExalted))}</b></span>
                    <span>${m.expectedCostExalted != null ? `${tr('Est. Exp:', 'Ort. Maliyet:')} <b>${esc(fmtCost(m.expectedCostExalted))}</b>` : `${tr('Med:', 'Medyan:')} <b>${esc(fmtCost(m.medianCostExalted))}</b>`}</span>
                  </div>
                  <small class="hint no-i18n">${esc(m.calculationTypeLabel || Calc().localizedCalcType(m.calculationType || 'Estimated Calculation', langCode()))}</small>
                </button>`;
            }).join('') || `<div class="empty">${tr('No eligible routes match your item state and risk policy.', 'Eşya durumunuz ve risk politikanızla uyumlu plan bulunamadı.')}</div>`}
          </div>
        </div>

        <div class="craft-panel">
          ${selected ? `
            <h3>${tr('Step-by-Step Interactive Guide', 'Adım Adım Uygulama Rehberi')}</h3>
            <p class="hint no-i18n">${esc(selected.title)}</p>
            <div class="craft-step-cards">
              ${selected.steps.map((s, idx) => {
                const matSummary = fmtMatSummary(s.currencyId, s.omens || []);
                return `
                <div class="craft-step-card">
                  <img src="${esc(getAssetForMat(s.currencyId))}" alt="">
                  <div class="craft-step-body">
                    <strong class="no-i18n">${tr('Step', 'Adım')} ${idx + 1}: ${esc(s.action)}</strong>
                    ${s.omens?.length ? `<div class="craft-step-omens">${s.omens.map(omId => {
                      const omObj = D().OMENS.find(x => x.id === omId);
                      return `<span class="craft-mini-omen"><img src="${esc(getAssetForMat(omId))}" alt=""> ${esc(omObj?.name || omId)}</span>`;
                    }).join('')}</div>` : ''}
                    <p>${esc(s.purpose)}</p>
                    <small class="hint no-i18n">${tr('Materials:', 'Gerekli Orb / Materyal:')} ${esc(matSummary.text)}</small>
                    <small class="hint no-i18n" style="display:block;margin-top:3px">${tr('Step Total:', 'Adım Toplamı:')} <b>${esc(fmtCost(s.costExalted))}</b> · ${tr('Risk:', 'Risk:')} ${esc(localizedRiskLabel(s.risk))}</small>
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div class="craft-conf-grid">
              <div><small>${tr('Median Cost', 'Medyan Maliyet')}</small><b class="no-i18n">${esc(fmtCost(selected.metrics.medianCostExalted))}</b></div>
              <div><small>${tr('90% Confidence Budget', '%90 Başarı Bütçesi')}</small><b class="no-i18n">${esc(fmtCost(selected.metrics.p90CostExalted))}</b></div>
              <div><small>${tr('Hit Inside Budget', 'Bütçe İçi Başarı')}</small><b class="no-i18n">${selected.metrics.pWithinBudget != null ? (selected.metrics.pWithinBudget * 100).toFixed(1) + '%' : '—'}</b></div>
            </div>
            <div class="actions left-actions">
              <button type="button" class="primary compact-btn" id="craft-load-route-sim">${tr('Load Combo in Simulator →', 'Kombinasyonu Simülatöre Aktar →')}</button>
              <button type="button" class="secondary compact-btn" id="craft-send-basket">${tr('Send to Crafting Basket ↗', 'Ekonomi Sepetine Gönder ↗')}</button>
              <button type="button" class="secondary compact-btn" id="craft-i-did-step">${tr('I Did This Step (Re-Paste)', 'İşlemi Yaptım (Sonucu Yapıştır)')}</button>
              <button type="button" class="secondary compact-btn" id="craft-log-real-session">${tr('Save to Real History', 'Gerçek Geçmişe Kaydet')}</button>
            </div>
          ` : `<div class="empty">${tr('Select a crafting plan on the left to inspect its steps.', 'Adımları görmek için soldan bir plan seçin.')}</div>`}
        </div>
      </div>

      ${state.liveTradeCheckState ? `<div class="craft-panel"><h3>${tr('Craft vs Trade Comparison', 'Craft vs Trade Karşılaştırması')}</h3><p class="hint no-i18n">${esc(state.liveTradeCheckState)}</p></div>` : ''}
    `;
  }

  function renderSimulatorView() {
    const el = $('craft-pane-simulator');
    if (!el || !state.simState) return;
    const s = state.simState;
    const lastStep = state.simStepsLog[state.simStepsLog.length - 1] || null;
    const addedLast = new Set((lastStep?.addedMods || []).map(m => m.id));
    const wt = Core().getWhittlingTargets(s);
    const whittleSet = new Set((wt.targets || []).map(t => t.id));

    const isEss = state.simMethodTab === 'essence';
    const isDesec = state.simMethodTab === 'desecration';

    let activeMatId = state.simCurrencyId;
    if (isEss) activeMatId = state.simEssenceId;
    if (isDesec) activeMatId = state.simBoneId;

    const evalPreview = isEss
      ? Core().evaluateEssence(s, state.simEssenceId, state.simOmenIds)
      : (isDesec ? Core().evaluateDesecration(s, state.simBoneId, state.simOmenIds) : Core().evaluateOperation(s, state.simCurrencyId, state.simOmenIds));

    const curObj = !isEss && !isDesec ? D().CURRENCIES.find(c => c.id === state.simCurrencyId) : null;
    const relevantOmens = D().OMENS.filter(o => {
      if (isEss) return (o.triggersOn || []).includes('perfect_essence');
      if (isDesec) return (o.triggersOn || []).includes('desecrate') || (o.triggersOn || []).includes('desecrate_reveal');
      if (!curObj) return false;
      const fam = curObj.family === 'rarity_rare' ? 'rarity_rare' : curObj.family;
      return (o.triggersOn || []).includes(fam) || (o.triggersOn || []).includes(curObj.id);
    });

    // Live Addition Tier Floor Preview
    const floorLevel = isEss ? (D().ESSENCES.find(e => e.id === state.simEssenceId)?.tier === 'Perfect' ? 50 : 1)
      : (isDesec ? (D().DESECRATION_MATERIALS.find(b => b.id === state.simBoneId)?.minModLevel || 1) : (curObj?.minModLevel || 1));
    const eligAddPool = Core().computeModifierPool(s, {
      minModLevel: floorLevel,
      ignoreSlotCap: true,
      assumeReplaceSlots: true
    }).filter(m => m.status === 'eligible' && m.eligibleTiers.length > 0);

    const stepCostObj = Calc().getSingleStepCost(activeMatId, state.simOmenIds, getPriceMap());

    el.innerHTML = `
      <div class="craft-sim-grid">
        <div class="craft-panel">
          <div class="craft-panel-head">
            <div>
              <h3>${tr('Realistic Multi-Omen Crafting Simulator', 'Gerçekçi Çoklu-Omen Crafting Simülatörü')}</h3>
              <p class="hint">${tr('Combine Orbs + multiple Omens (e.g. Perfect Chaos + Omen of Whittling + Dextral Erasure) or Perfect Essences with Crystallisation. Runes & Implicits are strictly protected.', 'Örnek: Perfect Chaos + Whittling + Dextral Erasure veya Perfect Essence + Crystallisation kombinasyonlarını deneyin. Rune, Implicit ve Fractured asla silinmez.')}</p>
            </div>
            <div class="actions" style="margin:0">
              <button type="button" class="secondary compact-btn" id="craft-sim-undo" ${!state.simUndoStack.length ? 'disabled' : ''}>↶ ${tr('Undo', 'Geri Al')}</button>
              <button type="button" class="secondary compact-btn" id="craft-sim-reset">${tr('Reset Copy', 'Kopyayı Sıfırla')}</button>
            </div>
          </div>

          <div class="lf-seg-pills">
            <button type="button" class="lf-seg ${!isEss && !isDesec ? 'active' : ''}" data-craft-sim-tab="currency">${tr('Orbs & Currency', 'Orb & Currency')}</button>
            <button type="button" class="lf-seg ${isEss ? 'active' : ''}" data-craft-sim-tab="essence">${tr('Essences (Lesser → Perfect)', 'Essence\'lar')}</button>
            <button type="button" class="lf-seg ${isDesec ? 'active' : ''}" data-craft-sim-tab="desecration">${tr('Abyssal Desecration', 'Desecration Kemikleri')}</button>
          </div>

          ${!isEss && !isDesec ? `
            <div class="craft-orb-gallery">
              ${D().CURRENCIES.filter(c => ['exalted', 'greater_exalted', 'perfect_exalted', 'chaos', 'greater_chaos', 'perfect_chaos', 'annul', 'regal', 'greater_regal', 'perfect_regal', 'alch', 'transmute', 'aug', 'divine', 'fracturing', 'vaal', 'hinekora_lock'].includes(c.id)).map(c => `
                <button type="button" class="craft-mat-tile ${c.id === state.simCurrencyId ? 'active' : ''}" data-craft-pick-orb="${esc(c.id)}" title="${esc(D().getLocalizedSummary(c, langCode()))}">
                  <img src="${esc(getAssetForMat(c.id))}" alt="">
                  <span class="no-i18n">${esc(c.name)}</span>
                </button>`).join('')}
            </div>` : ''}

          ${isEss ? `
            <div class="craft-sim-controls">
              <label style="flex:1">${tr('Select Essence (Lesser/Greater upgrades Magic -> Rare; Perfect/Corrupted replaces 1 mod on Rare)', 'Essence Seçin (Perfect/Corrupted Rare eşyada 1 mod silip garanti stat ekler)')}
                <select id="craft-sim-essence" style="width:100%">
                  ${D().ESSENCES.filter(e => !e.applicableClasses?.length || e.applicableClasses.includes(s.itemClass)).map(e => `<option value="${esc(e.id)}" ${e.id === state.simEssenceId ? 'selected' : ''}>${esc(e.name)} [${esc(e.affixType)}]</option>`).join('')}
                </select>
              </label>
            </div>` : ''}

          ${isDesec ? `
            <div class="craft-sim-controls">
              <label style="flex:1">${tr('Select Abyssal Desecration Bone', 'Abyssal Desecration Kemiği Seçin')}
                <select id="craft-sim-bone" style="width:100%">
                  ${D().DESECRATION_MATERIALS.filter(b => !b.applicableClasses?.length || b.applicableClasses.includes(s.itemClass)).map(b => `<option value="${esc(b.id)}" ${b.id === state.simBoneId ? 'selected' : ''}>${esc(b.name)} (mLvl ${b.minModLevel}+)</option>`).join('')}
                </select>
              </label>
            </div>` : ''}

          <div class="craft-omen-multi-box">
            <div class="craft-affix-head">
              <strong>${tr('Active Omens (Multi-Select Stacking)', 'Aktif Omenler (Çoklu Seçim)')}</strong>
              <small class="hint">${relevantOmens.length ? tr('Click Omens to stack compatible effects', 'Uyumlu Omenleri birden fazla tıklayarak birleştirin') : tr('No Omen triggers for this currency', 'Bu currency için aktif Omen bulunmuyor')}</small>
            </div>
            <div class="craft-omen-grid">
              ${relevantOmens.map(o => {
                const checked = state.simOmenIds.includes(o.id);
                const omSummary = D().getLocalizedSummary(o, langCode());
                return `
                  <button type="button" class="craft-omen-chip ${checked ? 'active' : ''}" data-craft-toggle-omen="${esc(o.id)}" title="${esc(omSummary)}">
                    <img src="${esc(getAssetForMat(o.id))}" alt="">
                    <div>
                      <strong class="no-i18n">${esc(o.name)}</strong>
                      <small>${esc(omSummary)}</small>
                    </div>
                  </button>`;
              }).join('')}
            </div>
          </div>

          <div class="craft-preview-outcomes">
            <div class="craft-sim-risk-bar ${evalPreview.eligibility === 'invalid' ? 'is-err' : (evalPreview.protectedAtRisk?.length ? 'is-warn' : 'is-ok')}">
              <div>
                <strong class="no-i18n">${esc(localizedRiskLabel(evalPreview.riskLevel))} · ${esc(evalPreview.reason)}</strong>
                <small class="no-i18n"> · ${tr('Step Cost:', 'Adım Maliyeti:')} <b>${esc(fmtCost(stepCostObj.costExalted))}</b></small>
                <div class="hint no-i18n" style="margin-top:3px">${tr('Required Orbs:', 'Harcanacaklar:')} ${esc(fmtMatSummary(activeMatId, state.simOmenIds).text)}</div>
              </div>
              <button type="button" class="primary compact-btn" id="craft-sim-apply" ${evalPreview.eligibility === 'invalid' ? 'disabled' : ''}>▶ ${tr('Execute Virtual Step', 'Simülasyon Adımını Çalıştır')}</button>
            </div>

            ${evalPreview.eligibility !== 'invalid' ? `
              <div class="craft-precheck-cols">
                <div class="craft-panel inner">
                  <b>${tr('Removal Candidates Before Execution:', 'İşlemde Silinebilecek Stat Adayları:')}</b>
                  ${evalPreview.removalPool?.length
                    ? `<ul class="craft-list">${evalPreview.removalPool.map(rm => {
                        const pct = (100 / evalPreview.removalPool.length).toFixed(1);
                        return `<li class="no-i18n">[${pct}%] [${rm.affixType}] ${esc(rm.text)} ${rm.modLevel ? `(mLvl ${rm.modLevel})` : ''} ${rm.plannerTag === 'keep' ? `<b>[${tr('KEEP RISK', 'KORUMA RİSKİ')}]</b>` : ''}</li>`;
                      }).join('')}</ul>`
                    : `<small class="hint">${tr('No existing modifiers will be removed (safe addition).', 'Mevcut hiçbir stat silinmez (güvenli ekleme).')}</small>`}
                </div>
                <div class="craft-panel inner">
                  <b>${tr('Addition Floor & Eligible Mod Pool:', 'Eklenecek Stat Havuzu & Tier Alt Sınırı:')}</b>
                  <small class="hint no-i18n" style="display:block;margin-top:2px">${tr('Min Mod Level Floor:', 'Minimum Mod Level:')} ${floorLevel} · ${tr('Eligible Families:', 'Gelebilecek Aileler:')} ${eligAddPool.length}</small>
                  <div class="craft-sim-pool-list">
                    ${eligAddPool.slice(0, 12).map(f => {
                      const lowT = f.eligibleTiers[f.eligibleTiers.length - 1]?.tier || '?';
                      const topT = f.eligibleTiers[0]?.tier || 1;
                      const span = topT === lowT ? `T${topT}` : `T${topT}–T${lowT}`;
                      return `
                        <div class="craft-sim-pool-row">
                          <strong class="no-i18n" title="${esc(f.name)}"><span class="craft-aff-badge">${f.affixType === 'prefix' ? 'P' : 'S'}</span> ${esc(f.name)}</strong>
                          <span class="craft-sim-pool-meta no-i18n"><span>${span}</span><span>· ${f.eligibleTiers.length} tier</span></span>
                        </div>`;
                    }).join('') || `<small class="hint">${tr('No eligible modifier families under current floor.', 'Bu mod seviyesi tabanında gelebilecek aile yok.')}</small>`}
                  </div>
                </div>
              </div>` : ''}
          </div>

          <div class="craft-sim-diff-cols">
            <div class="craft-item-card rarity-${esc(s.rarity || 'normal')}">
              <div class="craft-item-card-head">
                <img class="craft-item-card-art" referrerpolicy="no-referrer" src="${esc(state.itemIconUrl || resolveItemArtworkUrl(s))}" alt="" onerror="this.onerror=null;this.src='${esc(resolveItemArtworkUrl(s))}'">
                <div class="craft-item-card-titles">
                  <strong class="no-i18n">${esc(s.name || s.displayPrimary || s.baseType)}</strong>
                  <small class="no-i18n">${esc(s.baseType)} · ${esc(s.rarity.toUpperCase())}</small>
                </div>
                <span class="badge no-i18n">${tr('Virtual Spend:', 'Harcama:')} ${esc(fmtCost(state.simTotalCostExalted))}</span>
              </div>
              <div class="craft-item-props">
                <span>${esc(s.itemClass)}</span>
                <span>iLvl ${esc(s.itemLevel)} · Q${esc(s.quality || 0)}% · ${esc(s.sockets || 0)} ${tr('Sockets', 'Soket')}</span>
                <span>P ${s.prefixes.length}/${s.slotLimits.maxPrefixes} · S ${s.suffixes.length}/${s.slotLimits.maxSuffixes}</span>
              </div>
              <div class="craft-item-body">
                ${s.runes.length ? `
                  <div class="craft-item-sec-lbl"><span>${tr('Socketed Runes / Augments', 'Soketli Rün / Augment')}</span><small>${tr('Protected', 'Korumalı')}</small></div>
                  ${s.runes.map(r => `<div class="sim-mod-line is-rune no-i18n"><span class="sim-mod-txt">◆ ${esc(r.text)}</span><span class="sim-mod-tag">Rune</span></div>`).join('')}
                  <div class="craft-item-sep"></div>` : ''}
                ${s.implicits.length ? `
                  <div class="craft-item-sec-lbl"><span>${tr('Implicit Modifiers', 'Implicit Statlar')}</span><small>${tr('Protected', 'Korumalı')}</small></div>
                  ${s.implicits.map(im => `<div class="sim-mod-line is-implicit no-i18n"><span class="sim-mod-txt">◈ ${esc(im.text)}</span><span class="sim-mod-tag">Implicit</span></div>`).join('')}
                  <div class="craft-item-sep"></div>` : ''}
                ${(lastStep?.removedMods || []).length ? `
                  <div class="craft-item-sec-lbl"><span>${tr('Removed on Last Step', 'Son Adımda Silinen')}</span></div>
                  ${(lastStep.removedMods || []).map(rm => `<div class="sim-mod-line removed no-i18n"><span class="sim-mod-txt">− ${esc(rm.text)}</span><span class="sim-mod-tag is-del">${esc(rm.affixType)} · −</span></div>`).join('')}
                  <div class="craft-item-sep"></div>` : ''}
                <div class="craft-item-sec-lbl"><span>Prefixes</span><small>${s.prefixes.length}/${s.slotLimits.maxPrefixes}</small></div>
                ${s.prefixes.map(m => {
                  const isNew = addedLast.has(m.id);
                  const lvlInfo = `${esc(m.tier)}${m.modLevel ? ` · mLvl ${m.modLevel}` : ''}`;
                  return `<div class="sim-mod-line ${isNew ? 'added' : ''} no-i18n"><span class="sim-mod-txt">${isNew ? '+ ' : ''}${esc(m.text)}</span><span class="sim-mod-tag ${isNew ? 'is-new' : (m.fractured ? 'is-frac' : '')}">${isNew ? tr('NEW', 'YENİ') + ' · ' : ''}${lvlInfo}${m.fractured ? ' · 🔒' : ''}</span></div>`;
                }).join('') || `<small class="hint">${tr('No Prefixes rolled', 'Prefix yok')}</small>`}
                <div class="craft-item-sep"></div>
                <div class="craft-item-sec-lbl"><span>Suffixes</span><small>${s.suffixes.length}/${s.slotLimits.maxSuffixes}</small></div>
                ${s.suffixes.map(m => {
                  const isNew = addedLast.has(m.id);
                  const lvlInfo = `${esc(m.tier)}${m.modLevel ? ` · mLvl ${m.modLevel}` : ''}`;
                  return `<div class="sim-mod-line ${isNew ? 'added' : ''} no-i18n"><span class="sim-mod-txt">${isNew ? '+ ' : ''}${esc(m.text)}</span><span class="sim-mod-tag ${isNew ? 'is-new' : (m.fractured ? 'is-frac' : '')}">${isNew ? tr('NEW', 'YENİ') + ' · ' : ''}${lvlInfo}${m.fractured ? ' · 🔒' : ''}</span></div>`;
                }).join('') || `<small class="hint">${tr('No Suffixes rolled', 'Suffix yok')}</small>`}
              </div>
            </div>
            <div class="craft-panel inner">
              <div class="craft-affix-head" style="margin-bottom:6px">
                <strong>${tr('Virtual Step Log', 'Sanal İşlem Geçmişi')}</strong>
                <small class="hint no-i18n">${state.simStepsLog.length} ${tr('steps', 'adım')}</small>
              </div>
              <div class="craft-sim-log">
                ${state.simStepsLog.slice().reverse().map((st, rIdx) => {
                  const stepNum = state.simStepsLog.length - rIdx;
                  const remTxt = st.removedMods.map(x => `[${x.affixType}] ${x.text}`).join(' · ') || tr('None', 'Yok');
                  const addTxt = st.addedMods.map(x => `[${x.affixType}${x.tier ? ' · ' + x.tier : ''}] ${x.text}`).join(' · ') || tr('None', 'Yok');
                  return `
                    <div class="craft-step-log-card no-i18n">
                      <div class="craft-step-log-head">
                        <b>#${stepNum} · ${esc(st.label)}</b>
                        ${st.costExalted ? `<small>${esc(fmtCost(st.costExalted))}</small>` : ''}
                      </div>
                      <div class="craft-step-diff-row is-rem">− ${tr('Removed:', 'Silinen:')} ${esc(remTxt)}</div>
                      <div class="craft-step-diff-row is-add">+ ${tr('Added:', 'Eklenen:')} ${esc(addTxt)}</div>
                    </div>`;
                }).join('') || `<div class="hint">${tr('No virtual steps executed yet.', 'Henüz sanal adım çalıştırılmadı.')}</div>`}
              </div>
            </div>
          </div>
        </div>

        <div class="craft-panel">
          <h3>${tr('Mass Monte Carlo Simulation', 'Çoklu Monte Carlo Simülasyonu')}</h3>
          <p class="hint">${tr('Runs the active currency + active Omens repeatedly on isolated copies to estimate target hit odds and budget spread.', 'Seçili Orb ve Omen kombinasyonunu binlerce kez deneyerek hedef stat tutma olasılığını ve maliyet dağılımını hesaplar.')}</p>
          <div class="two">
            <label>${tr('Iterations', 'Deneme Sayısı')}
              <select id="craft-mc-iters">
                <option value="1000" ${state.mcIterations === 1000 ? 'selected' : ''}>1,000</option>
                <option value="5000" ${state.mcIterations === 5000 ? 'selected' : ''}>5,000</option>
                <option value="10000" ${state.mcIterations === 10000 ? 'selected' : ''}>10,000</option>
                <option value="50000" ${state.mcIterations === 50000 ? 'selected' : ''}>50,000</option>
              </select>
            </label>
            <label>${tr('Seed', 'Rastgelelik Tohumu (Seed)')}
              <input type="number" id="craft-mc-seed" value="${state.mcSeed}">
            </label>
          </div>
          <div class="actions left-actions">
            <button type="button" class="primary compact-btn" id="craft-mc-run" ${state.mcRunning ? 'disabled' : ''}>${state.mcRunning ? `${tr('Running...', 'Çalışıyor...')} ${state.mcProgress}%` : tr('Run Monte Carlo', 'Simülasyonu Başlat')}</button>
            ${state.mcRunning ? `<button type="button" class="secondary compact-btn" id="craft-mc-cancel">${tr('Cancel', 'İptal Et')}</button>` : ''}
          </div>
          ${state.mcResult ? `
            <div class="craft-conf-grid">
              <div><small>${tr('Success Rate', 'Başarı Oranı')}</small><b class="no-i18n">${(state.mcResult.successRate * 100).toFixed(2)}% (${state.mcResult.successes}/${state.mcResult.iterations})</b></div>
              <div><small>${tr('Keep Loss Rate', 'Korumalı Mod Kaybı')}</small><b class="no-i18n">${(state.mcResult.keepLossRate * 100).toFixed(2)}%</b></div>
              <div><small>${tr('Median Spend', 'Medyan Harcama')}</small><b class="no-i18n">${esc(fmtCost(state.mcResult.medianCostExalted))}</b></div>
              <div><small>${tr('90th Percentile', '%90 Bütçe Sınırı')}</small><b class="no-i18n">${esc(fmtCost(state.mcResult.p90CostExalted))}</b></div>
            </div>
            <small class="hint">${esc(state.mcResult.caveat)}</small>
          ` : ''}
        </div>
      </div>
    `;
  }

  function getFilteredMaterials() {
    const lg = langCode();
    const allMats = [
      ...D().CURRENCIES.map(c => ({ kind: 'Currency', ...c })),
      ...D().OMENS.map(o => ({ kind: 'Omen', ...o })),
      ...D().ESSENCES.map(e => ({ kind: 'Essence', ...e })),
      ...D().DESECRATION_MATERIALS.map(b => ({ kind: 'Desecration', ...b })),
      ...D().SPECIAL_MATERIALS.map(s => ({ kind: 'Special', ...s }))
    ];
    const q = state.dbQuery.trim().toLowerCase();
    const filteredMats = allMats.filter(m => {
      if (state.dbCategory !== 'all' && m.kind.toLowerCase() !== state.dbCategory) return false;
      if (q && !m.name.toLowerCase().includes(q) && !(D().getLocalizedSummary(m, lg) || '').toLowerCase().includes(q)) return false;
      return true;
    }).slice(0, 60);
    return { allMats, filteredMats, lg };
  }

  function buildDbMatListHtml() {
    const priceMap = getPriceMap();
    const { filteredMats, lg } = getFilteredMaterials();
    return filteredMats.map(m => {
      const exVal = priceMap[m.id];
      const smartHint = exVal != null ? fmtCost(exVal) : '—';
      return `
      <div class="craft-mat-row">
        <div class="craft-op-top" style="flex:1">
          <img src="${esc(getAssetForMat(m.id))}" alt="">
          <div>
            <strong class="no-i18n">[${esc(m.kind)}] ${esc(m.name)}</strong>
            <small class="hint">${esc(D().getLocalizedSummary(m, lg))} (${esc(m.verificationStatus || 'Verified')}) · <b class="no-i18n">${esc(smartHint)}</b></small>
          </div>
        </div>
        <label class="lf-inline-field no-i18n">
          <span>Ex</span>
          <input type="number" step="any" data-craft-price-id="${esc(m.id)}" value="${exVal ?? ''}" placeholder="?" style="width:74px">
        </label>
      </div>`;
    }).join('') || `<div class="empty">${tr('No materials matched your search.', 'Aramanızla eşleşen materyal bulunamadı.')}</div>`;
  }

  function renderDbListOnly() {
    const host = $('craft-mat-list-host');
    if (host) host.innerHTML = buildDbMatListHtml();
    else renderHistoryAndDbView();
  }

  function renderHistoryAndDbView() {
    const el = $('craft-pane-history');
    if (!el) return;
    const { allMats } = getFilteredMaterials();

    el.innerHTML = `
      <div class="craft-history-grid">
        <div class="craft-panel">
          <div class="craft-panel-head">
            <div>
              <h3>${tr('Real Crafting Investment Ledger', 'Gerçek Crafting Maliyet & Geçmiş Kaydı')}</h3>
              <p class="hint">${tr('Tracks only real sessions logged by you; virtual simulator runs never pollute actual expenses.', 'Yalnızca gerçekte kaydettiğiniz işlemleri tutar; sanal simülatör harcamaları eklenmez.')}</p>
            </div>
            <select id="craft-hist-filter">
              <option value="all" ${state.historyFilterStatus === 'all' ? 'selected' : ''}>${tr('All', 'Tümü')}</option>
              <option value="active" ${state.historyFilterStatus === 'active' ? 'selected' : ''}>${tr('In Progress', 'Devam Ediyor')}</option>
              <option value="succeeded" ${state.historyFilterStatus === 'succeeded' ? 'selected' : ''}>${tr('Succeeded', 'Başarılı')}</option>
              <option value="abandoned" ${state.historyFilterStatus === 'abandoned' ? 'selected' : ''}>${tr('Abandoned / Bricked', 'İptal / Yandı')}</option>
            </select>
          </div>
          <div class="craft-hist-list">
            ${state.historySessions.filter(s => state.historyFilterStatus === 'all' || s.status === state.historyFilterStatus).map(s => `
              <div class="craft-hist-row">
                <div>
                  <strong class="no-i18n">${esc(s.baseType)} (${esc(s.itemClass)})</strong>
                  <small class="hint no-i18n">${esc(s.date.slice(0, 10))} · ${tr('Dataset', 'Veri')}: ${esc(s.datasetVersion)} · ${tr('Spend:', 'Harcama:')} ${esc(fmtCost(s.totalSpendExalted))} · ${tr('Status:', 'Durum:')} ${esc(s.status)}</small>
                </div>
                <div class="actions" style="margin:0">
                  <button type="button" class="secondary mini-btn" data-craft-hist-open="${esc(s.id)}">${tr('Load', 'Yükle')}</button>
                  <button type="button" class="secondary mini-btn" data-craft-hist-del="${esc(s.id)}">×</button>
                </div>
              </div>`).join('') || `<div class="empty">${tr('No real crafting sessions recorded yet.', 'Henüz gerçek crafting oturumu kaydedilmedi.')}</div>`}
          </div>
        </div>

        <div class="craft-panel">
          <div class="craft-panel-head">
            <h3>${tr('Materials & Market Price Registry', 'Materyaller & Piyasa Fiyat Kaydı')}</h3>
            <button type="button" class="secondary compact-btn" id="craft-db-refresh-prices">${tr('Sync Live Prices', 'Canlı Kurları Güncelle')}</button>
          </div>
          <div class="craft-pool-toolbar">
            <input type="search" id="craft-db-search" value="${esc(state.dbQuery)}" placeholder="${tr('Search Currency, Omen, Essence, Jawbone, Alloy...', 'Currency, Omen, Essence, Jawbone, Alloy ara...')}">
            <select id="craft-db-cat">
              <option value="all" ${state.dbCategory === 'all' ? 'selected' : ''}>${tr('All', 'Tümü')} (${allMats.length})</option>
              <option value="currency" ${state.dbCategory === 'currency' ? 'selected' : ''}>Currency</option>
              <option value="omen" ${state.dbCategory === 'omen' ? 'selected' : ''}>${tr('Omens', 'Omenler')}</option>
              <option value="essence" ${state.dbCategory === 'essence' ? 'selected' : ''}>${tr('Essences', 'Essence\'lar')}</option>
              <option value="desecration" ${state.dbCategory === 'desecration' ? 'selected' : ''}>${tr('Abyssal Bones', 'Abyssal Kemikler')}</option>
              <option value="special" ${state.dbCategory === 'special' ? 'selected' : ''}>${tr('Alloys / Special', 'Alloy / Özel')}</option>
            </select>
          </div>
          <div class="craft-mat-list" id="craft-mat-list-host">
            ${buildDbMatListHtml()}
          </div>
        </div>
      </div>
    `;
  }

  function renderAll() {
    renderHeader();
    const shell = $('craft-shell');
    if (shell) {
      shell.querySelectorAll('[data-craft-tab]').forEach(t => t.classList.toggle('active', t.dataset.craftTab === state.activeTab));
      shell.querySelectorAll('.craft-pane').forEach(p => p.classList.toggle('active', p.id === `craft-pane-${state.activeTab}`));
    }
    if (state.activeTab === 'analysis') renderAnalysisView();
    else if (state.activeTab === 'targets') renderTargetsView();
    else if (state.activeTab === 'plans') renderPlansView();
    else if (state.activeTab === 'simulator') renderSimulatorView();
    else if (state.activeTab === 'history') renderHistoryAndDbView();
  }

  async function runChunkedMonteCarlo() {
    if (state.mcRunning || !state.itemState) return;
    state.mcRunning = true;
    state.mcCancelled = false;
    state.mcProgress = 0;

    const isEss = state.simMethodTab === 'essence';
    const isDesec = state.simMethodTab === 'desecration';
    const activeMatId = isEss ? state.simEssenceId : (isDesec ? state.simBoneId : state.simCurrencyId);
    const stepDef = { currencyId: activeMatId, omens: [...state.simOmenIds], isEssence: isEss, isDesecration: isDesec };

    const total = Number(state.mcIterations) || 5000;
    const chunk = 400;
    let done = 0;
    let successes = 0;
    let keepLosses = 0;
    const costs = [];
    const rand = Calc().mulberry32(state.mcSeed || 42);
    const priceMap = getPriceMap();

    while (done < total && !state.mcCancelled) {
      const n = Math.min(chunk, total - done);
      for (let i = 0; i < n; i++) {
        let cur = Calc().cloneState(state.itemState);
        const r = Calc().executeOperation(cur, stepDef.currencyId, stepDef.omens, { rand, isEssence: stepDef.isEssence, isDesecration: stepDef.isDesecration });
        const c = Calc().getSingleStepCost(stepDef.currencyId, stepDef.omens, priceMap).costExalted || 0;
        if (r.ok) {
          if (r.protectedLost.length) keepLosses++;
          cur = r.after;
          if (Calc().targetsSatisfiedOnItem(cur, state.targets, 'all') && !r.protectedLost.length) successes++;
        }
        costs.push(c);
      }
      done += n;
      state.mcProgress = Math.round((done / total) * 100);
      renderSimulatorView();
      await new Promise(r => setTimeout(r, 4));
    }

    state.mcRunning = false;
    if (!state.mcCancelled && costs.length) {
      costs.sort((a, b) => a - b);
      const pct = q => costs[Math.min(costs.length - 1, Math.floor(q * costs.length))] || 0;
      const hitRate = successes / costs.length;
      const geomEst = hitRate > 0 ? Math.ceil(Math.log(0.5) / Math.log(1 - hitRate)) * (costs[0] || 0) : 0;
      state.mcResult = {
        iterations: costs.length,
        successes,
        successRate: hitRate,
        keepLossRate: keepLosses / costs.length,
        medianCostExalted: geomEst ? Number(geomEst.toFixed(1)) : pct(0.5),
        p90CostExalted: hitRate > 0 ? Number((Math.ceil(Math.log(0.1) / Math.log(1 - hitRate)) * (costs[0] || 0)).toFixed(1)) : pct(0.90),
        caveat: successes === 0
          ? tr('0 hits observed in sample for single-step combo; adjust Target Modifiers or ensure slots match.', 'Bu örneklemde tek adımlı kombinasyonda isabet çıkmadı; Hedef Statları kontrol edin veya deneme sayısını artırın.')
          : tr(`Simulated ${activeMatId} (seed ${state.mcSeed || 42}).`, `${fmtMatSummary(activeMatId, state.simOmenIds).parts.map(p => p.name).join(' + ')} simüle edildi (seed ${state.mcSeed || 42}).`)
      };
    }
    renderSimulatorView();
  }

  function bindEvents() {
    const shell = $('craft-shell');
    if (!shell) return;

    shell.addEventListener('click', e => {
      const tab = e.target.closest('[data-craft-tab]');
      if (tab) { state.activeTab = tab.dataset.craftTab; renderAll(); return; }

      const simTabBtn = e.target.closest('[data-craft-sim-tab]');
      if (simTabBtn) {
        state.simMethodTab = simTabBtn.dataset.craftSimTab;
        if (state.simMethodTab === 'essence') state.simOmenIds = ['omen_dextral_crystallisation'];
        else if (state.simMethodTab === 'desecration') state.simOmenIds = ['omen_dextral_necromancy'];
        else state.simOmenIds = ['omen_whittling', 'omen_dextral_erasure'];
        renderSimulatorView();
        return;
      }

      const pickOrb = e.target.closest('[data-craft-pick-orb]');
      if (pickOrb) {
        state.simCurrencyId = pickOrb.dataset.craftPickOrb;
        const cObj = D().CURRENCIES.find(c => c.id === state.simCurrencyId);
        const fam = cObj?.family === 'rarity_rare' ? 'rarity_rare' : cObj?.family;
        state.simOmenIds = state.simOmenIds.filter(oid => {
          const o = D().OMENS.find(x => x.id === oid);
          return o && ((o.triggersOn || []).includes(fam) || (o.triggersOn || []).includes(state.simCurrencyId));
        });
        renderSimulatorView();
        return;
      }

      const toggleOm = e.target.closest('[data-craft-toggle-omen]');
      if (toggleOm) {
        const oId = toggleOm.dataset.craftToggleOmen;
        const idx = state.simOmenIds.indexOf(oId);
        if (idx >= 0) {
          state.simOmenIds.splice(idx, 1);
        } else {
          const newOm = D().OMENS.find(x => x.id === oId);
          // Mutually exclude conflicting Sinistral vs Dextral on same side
          if (newOm?.restrictAffixRemove) {
            state.simOmenIds = state.simOmenIds.filter(id => {
              const ex = D().OMENS.find(x => x.id === id);
              return !ex?.restrictAffixRemove || ex.restrictAffixRemove === newOm.restrictAffixRemove;
            });
          }
          if (newOm?.restrictAffixAdd) {
            state.simOmenIds = state.simOmenIds.filter(id => {
              const ex = D().OMENS.find(x => x.id === id);
              return !ex?.restrictAffixAdd || ex.restrictAffixAdd === newOm.restrictAffixAdd;
            });
          }
          state.simOmenIds.push(oId);
        }
        renderSimulatorView();
        return;
      }

      const togglePreset = e.target.closest('[data-craft-toggle-preset]');
      if (togglePreset) {
        const fId = togglePreset.dataset.craftTogglePreset;
        const fam = D().MODIFIER_FAMILIES.find(f => f.familyId === fId);
        if (fam) {
          const idx = state.targets.findIndex(t => t.familyId === fId);
          if (idx >= 0) state.targets.splice(idx, 1);
          else state.targets.push({ familyId: fam.familyId, name: fam.name, affixType: fam.affixType, modGroup: fam.modGroup, maxTierNum: null });
          recomputeRoutes();
          renderTargetsView();
        }
        return;
      }

      const id = e.target.closest('button')?.id;
      if (id === 'craft-sample-btn') { state.clipFeedback = ''; loadItemIntoWorkspace(SAMPLE_GREATSWORD, 'sample'); return; }
      if (id === 'craft-load-clip-btn') {
        loadFromClipboardFast();
        return;
      }
      if (id === 'craft-paste-modal-btn') {
        const m = $('craft-paste-modal');
        if (m) {
          m.hidden = false;
          setTimeout(() => $('craft-paste-textarea')?.focus(), 20);
        }
        return;
      }
      if (id === 'craft-manual-modal-btn') { const m = $('craft-manual-modal'); if (m) m.hidden = false; return; }
      if (id === 'craft-keep-pre') { state.itemState?.prefixes.forEach(m => { m.plannerTag = 'keep'; }); renderAnalysisView(); return; }
      if (id === 'craft-keep-suf') { state.itemState?.suffixes.forEach(m => { m.plannerTag = 'keep'; }); renderAnalysisView(); return; }
      if (id === 'craft-clear-tags') { Core().getAllExplicitMods(state.itemState).forEach(m => { if (!m.fractured) m.plannerTag = 'keep_unset'; }); renderAnalysisView(); return; }
      if (id === 'craft-goto-targets') { state.activeTab = 'targets'; renderAll(); return; }
      if (id === 'craft-goto-plans') { recomputeRoutes(); state.activeTab = 'plans'; renderAll(); return; }
      if (id === 'craft-recalc-routes') { recomputeRoutes(); renderPlansView(); return; }
      if (id === 'craft-send-filter-btn' && state.itemState?.baseType) { root.filterWorkspace?.addBaseType?.(state.itemState.baseType); return; }
      if (id === 'craft-fetch-prices' || id === 'craft-db-refresh-prices') {
        refreshExchangeRates(true);
        return;
      }
      if (id === 'craft-trade-compare-btn' && state.itemState) {
        const lg = encodeURIComponent($('market-league')?.value || 'Conquerors of Wraeclast');
        const q = { query: { status: { option: 'available' }, type: state.itemState.baseType } };
        root.poeCompanion?.openOfficialMarket?.(`https://www.pathofexile.com/trade2/search/poe2/${lg}?q=${encodeURIComponent(JSON.stringify(q))}`).catch(() => {});
        state.liveTradeCheckState = tr(
          `Opened PoE 2 Official Trade for "${state.itemState.baseType}". Compare live buyouts against Crafting estimates above.`,
          `"${state.itemState.baseType}" için Resmi PoE 2 Trade araması açıldı. Canlı satış fiyatlarını yukarıdaki craft maliyetiyle karşılaştırabilirsiniz.`
        );
        renderPlansView();
        return;
      }
      if (id === 'craft-load-route-sim') {
        const sel = state.routesResult?.routes?.find(r => r.id === state.selectedRouteId);
        if (sel?.steps?.[0]) {
          state.simMethodTab = sel.methodType === 'desecration' ? 'desecration' : (sel.methodType === 'perfect_essence' ? 'essence' : 'currency');
          if (state.simMethodTab === 'essence') state.simEssenceId = sel.steps[0].currencyId;
          else if (state.simMethodTab === 'desecration') state.simBoneId = sel.steps[0].currencyId;
          else state.simCurrencyId = sel.steps[0].currencyId;
          state.simOmenIds = [...(sel.steps[0].omens || [])];
        }
        state.activeTab = 'simulator';
        renderAll();
        return;
      }
      if (id === 'craft-send-basket') {
        const sel = state.routesResult?.routes?.find(r => r.id === state.selectedRouteId);
        const mats = [];
        for (const st of (sel?.steps || [])) {
          const summary = fmtMatSummary(st.currencyId, st.omens || []);
          for (const p of (summary.parts || [])) mats.push({ id: p.id, name: p.name, qty: p.qty });
        }
        if (mats.length) root.economyWorkspace?.importMaterialsFromCrafting?.(mats);
        return;
      }
      if (id === 'craft-i-did-step') {
        loadFromClipboardFast().then(ok => {
          if (!ok) {
            const m = $('craft-paste-modal');
            if (m) {
              m.hidden = false;
              setTimeout(() => $('craft-paste-textarea')?.focus(), 20);
            }
          }
        });
        return;
      }
      if (id === 'craft-log-real-session' && state.itemState) {
        const sel = state.routesResult?.routes?.find(r => r.id === state.selectedRouteId);
        state.historySessions.unshift({
          id: `hist_${Date.now()}`, date: new Date().toISOString(),
          baseType: state.itemState.baseType, itemClass: state.itemState.itemClass, status: 'active',
          totalSpendExalted: sel?.metrics?.singleStepExalted || 0, datasetVersion: D().DATASET_MANIFEST.datasetVersion,
          snapshot: state.itemState
        });
        saveHistory(); state.activeTab = 'history'; renderAll();
        return;
      }
      if (id === 'craft-sim-apply' && state.simState) {
        const isEss = state.simMethodTab === 'essence';
        const isDesec = state.simMethodTab === 'desecration';
        const actId = isEss ? state.simEssenceId : (isDesec ? state.simBoneId : state.simCurrencyId);
        const sc = Calc().getSingleStepCost(actId, state.simOmenIds, getPriceMap());
        const nextRes = Calc().executeOperation(state.simState, actId, state.simOmenIds, { seed: Date.now(), isEssence: isEss, isDesecration: isDesec });
        if (nextRes.ok) {
          state.simUndoStack.push({ simState: state.simState, cost: state.simTotalCostExalted });
          state.simState = nextRes.after;
          state.simTotalCostExalted += (sc.costExalted || 0);
          const stepLabel = fmtMatSummary(actId, state.simOmenIds).parts.map(p => `${p.qty}× ${p.name}`).join(' + ');
          state.simStepsLog.push({ label: stepLabel, removedMods: nextRes.removedMods, addedMods: nextRes.addedMods });
          renderSimulatorView();
        }
        return;
      }
      if (id === 'craft-sim-undo' && state.simUndoStack.length) {
        const prev = state.simUndoStack.pop();
        state.simState = prev.simState; state.simTotalCostExalted = prev.cost; state.simStepsLog.pop();
        renderSimulatorView(); return;
      }
      if (id === 'craft-sim-reset' && state.itemState) {
        state.simState = Calc().cloneState(state.itemState);
        state.simUndoStack = []; state.simStepsLog = []; state.simTotalCostExalted = 0;
        renderSimulatorView(); return;
      }
      if (id === 'craft-mc-run') { runChunkedMonteCarlo(); return; }
      if (id === 'craft-mc-cancel') { state.mcCancelled = true; return; }

      const addT = e.target.closest('[data-craft-add-target]');
      if (addT) {
        const familyId = addT.dataset.craftAddTarget;
        const maxTierNum = Number($(`craft-tf-${familyId}`)?.value) || null;
        if (!state.targets.some(t => t.familyId === familyId)) {
          state.targets.push({ familyId, name: addT.dataset.craftTargetName, affixType: addT.dataset.craftTargetAffix, modGroup: addT.dataset.craftTargetGroup, maxTierNum });
        }
        recomputeRoutes(); renderTargetsView(); return;
      }
      const remT = e.target.closest('[data-craft-rem-target]');
      if (remT) { state.targets.splice(Number(remT.dataset.craftRemTarget), 1); recomputeRoutes(); renderTargetsView(); return; }
      const rCard = e.target.closest('[data-craft-route]');
      if (rCard) { state.selectedRouteId = rCard.dataset.craftRoute; renderPlansView(); return; }
      const hOpen = e.target.closest('[data-craft-hist-open]');
      if (hOpen) {
        const rec = state.historySessions.find(x => x.id === hOpen.dataset.craftHistOpen);
        if (rec?.snapshot) { state.itemState = Calc().cloneState(rec.snapshot); state.activeTab = 'analysis'; renderAll(); }
        return;
      }
      const hDel = e.target.closest('[data-craft-hist-del]');
      if (hDel) { state.historySessions = state.historySessions.filter(x => x.id !== hDel.dataset.craftHistDel); saveHistory(); renderHistoryAndDbView(); }
    });

    shell.addEventListener('change', e => {
      const mSel = e.target.closest('[data-craft-mod-tag]');
      if (mSel && state.itemState) {
        const mod = Core().getAllExplicitMods(state.itemState).find(m => m.id === mSel.dataset.craftModTag);
        if (mod) mod.plannerTag = mSel.value;
        renderAnalysisView(); return;
      }
      if (e.target.id === 'craft-pool-affix') { state.poolFilterAffix = e.target.value; renderTargetsView(); return; }
      if (e.target.id === 'craft-pool-status') { state.poolFilterStatus = e.target.value; renderTargetsView(); return; }
      if (e.target.id === 'craft-assume-replace') { state.assumeReplaceSlots = e.target.checked; renderTargetsView(); return; }
      if (e.target.id === 'craft-show-incompat') { state.showIncompatibleMods = e.target.checked; renderTargetsView(); return; }
      if (e.target.id === 'craft-budget-amt') { state.budgetAmount = Number(e.target.value) || 0; recomputeRoutes(); renderPlansView(); return; }
      if (e.target.id === 'craft-budget-unit') { state.budgetUnit = e.target.value; recomputeRoutes(); renderPlansView(); return; }
      if (e.target.id === 'craft-risk-policy') { state.riskTolerance = e.target.value; recomputeRoutes(); renderPlansView(); return; }
      if (e.target.id === 'craft-sim-essence') { state.simEssenceId = e.target.value; renderSimulatorView(); return; }
      if (e.target.id === 'craft-sim-bone') { state.simBoneId = e.target.value; renderSimulatorView(); return; }
      if (e.target.id === 'craft-mc-iters') { state.mcIterations = Number(e.target.value) || 5000; return; }
      if (e.target.id === 'craft-mc-seed') { state.mcSeed = Number(e.target.value) || 42; return; }
      if (e.target.id === 'craft-hist-filter') { state.historyFilterStatus = e.target.value; renderHistoryAndDbView(); return; }
      if (e.target.id === 'craft-db-cat') { state.dbCategory = e.target.value; renderHistoryAndDbView(); return; }
      const pInput = e.target.closest('[data-craft-price-id]');
      if (pInput) {
        const val = Number(pInput.value);
        if (Number.isFinite(val) && val >= 0) state.priceState.overrides[pInput.dataset.craftPriceId] = val;
        savePrices();
      }
    });

    shell.addEventListener('input', e => {
      if (e.target.id === 'craft-pool-search') { state.poolQuery = e.target.value; renderTargetsPoolOnly(); }
      else if (e.target.id === 'craft-db-search') { state.dbQuery = e.target.value; renderDbListOnly(); }
    });

    $('craft-paste-close')?.addEventListener('click', () => { $('craft-paste-modal').hidden = true; });
    $('craft-paste-confirm')?.addEventListener('click', () => {
      const txt = $('craft-paste-textarea')?.value || '';
      if (!txt.trim()) return;
      $('craft-paste-modal').hidden = true;
      state.clipFeedback = tr('Imported from text', 'Metinden yüklendi');
      loadItemIntoWorkspace(txt, 'clipboard');
      state.activeTab = 'analysis';
      renderAll();
    });
    $('craft-paste-clip-confirm')?.addEventListener('click', async () => {
      const ok = await loadFromClipboardFast();
      if (ok) $('craft-paste-modal').hidden = true;
    });

    // Direct Ctrl+V inside Crafting Lab loads clipboard item text without opening any modal
    document.addEventListener('paste', e => {
      const page = $('page-crafting');
      if (!page || !page.classList.contains('active')) return;
      const modalOpen = !$('craft-paste-modal')?.hidden || !$('craft-manual-modal')?.hidden;
      if (modalOpen) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const txt = e.clipboardData?.getData('text') || '';
      if (/(?:^|\n)\s*(?:Rarity:|Item Class:)/i.test(txt)) {
        e.preventDefault();
        state.clipFeedback = tr('✓ Pasted directly (Ctrl+V)', '✓ Panodan yapıştırıldı (Ctrl+V)');
        loadItemIntoWorkspace(txt, 'clipboard');
        state.activeTab = 'analysis';
        renderAll();
      }
    });

    $('craft-manual-close')?.addEventListener('click', () => { $('craft-manual-modal').hidden = true; });
    $('craft-manual-confirm')?.addEventListener('click', () => {
      const baseType = $('craft-man-base')?.value || 'Greatsword';
      const itemClass = $('craft-man-class')?.value || Core().inferItemClassHeuristic(baseType);
      const rarity = $('craft-man-rarity')?.value || 'normal';
      const itemLevel = Number($('craft-man-ilvl')?.value) || 82;
      $('craft-manual-modal').hidden = true;
      loadItemIntoWorkspace({ baseType, itemClass, rarity, itemLevel }, 'manual');
      state.activeTab = 'analysis';
      renderAll();
    });
  }

  function openWithExternalItem(rawOrItem, sourceType = 'external') {
    if (!state.initialized) init();
    document.querySelector('.nav[data-page="crafting"]')?.click();
    loadItemIntoWorkspace(rawOrItem, sourceType);
    state.activeTab = 'analysis';
    renderAll();
  }

  async function init() {
    if (state.initialized) return;
    state.initialized = true;
    loadPersistence();
    bindEvents();
    try {
      const st = await root.poeCompanion?.getCatalogueStats?.();
      if (st?.flat?.length) state.tradeStats = st.flat;
      else if (st && root.PoeGearEditor?.flattenTradeStats && Array.isArray(st.result || st)) {
        state.tradeStats = root.PoeGearEditor.flattenTradeStats(st.result || st);
      }
    } catch {}
    if (!state.itemState) loadItemIntoWorkspace(SAMPLE_GREATSWORD, 'sample');
    else renderAll();
    refreshExchangeRates(false);
  }

  function reRenderForLanguage() {
    if (!state.initialized) return;
    if (state.itemState) {
      recomputeRoutes();
      renderHeader();
      renderAnalysisView();
      renderTargetsView();
      renderPlansView();
      renderSimulatorView();
      renderHistoryAndDbView();
      const shell = $('craft-shell');
      if (shell) {
        shell.querySelectorAll('[data-craft-tab]').forEach(t => t.classList.toggle('active', t.dataset.craftTab === state.activeTab));
        shell.querySelectorAll('.craft-pane').forEach(p => p.classList.toggle('active', p.id === `craft-pane-${state.activeTab}`));
      }
    } else {
      renderAll();
    }
  }

  root.craftingWorkspace = {
    init,
    openWithExternalItem,
    reRenderForLanguage,
    getState: () => state
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
